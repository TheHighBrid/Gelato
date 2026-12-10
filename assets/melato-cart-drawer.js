(() => {
  'use strict';

  // Global storefront QA layer. Derive the sibling Shopify asset URL from this script
  // so the fix stays cache-versioned with the theme instead of hard-coding a CDN host.
  try {
    const current = document.currentScript?.src || '';
    if (current && !document.querySelector('script[data-melato-mobile-qa]')) {
      const qaUrl = current.replace(/melato-cart-drawer\.js(?:\?[^#]*)?$/i, 'melato-mobile-qa-20260826.js');
      if (qaUrl !== current) {
        const qa = document.createElement('script');
        qa.src = qaUrl;
        qa.defer = true;
        qa.dataset.melatoMobileQa = 'true';
        document.head.appendChild(qa);
      }
    }
  } catch (error) {
    console.warn('Melato QA loader:', error);
  }

  const drawer = document.getElementById('cart-drawer') || document.querySelector('.cart-drawer');
  if (!drawer) return;

  const overlay = document.getElementById('drip-overlay') || document.querySelector('[data-overlay]');
  const pendingForms = new WeakSet();
  let lastFocused = null;
  let requestSeq = 0;
  let appliedSeq = 0;
  let syncSeq = 0;
  let lastCart = null;

  const STRINGS = {
    en: {
      added: 'Added to cart',
      addError: 'Unable to add to cart.',
      updateError: 'We could not update your bag. Please try again.',
      selectOption: 'Select an available option.',
      syncError: 'Your bag changed on Shopify. Refresh the page to see the latest quantities.',
      oneSize: 'One size',
      decrease: 'Decrease quantity',
      increase: 'Increase quantity',
      quantity: 'Quantity',
      remove: 'Remove'
    },
    fr: {
      added: 'Ajouté au panier',
      addError: 'Impossible d’ajouter au panier.',
      updateError: 'Impossible de mettre à jour votre panier. Veuillez réessayer.',
      selectOption: 'Choisissez une option disponible.',
      syncError: 'Votre panier a changé sur Shopify. Actualisez la page pour voir les quantités à jour.',
      oneSize: 'Taille unique',
      decrease: 'Diminuer la quantité',
      increase: 'Augmenter la quantité',
      quantity: 'Quantité',
      remove: 'Retirer'
    }
  };

  const locale = () => document.documentElement.lang || navigator.language || 'en-CA';
  const isFrenchLocale = () => locale().toLowerCase().startsWith('fr');
  const strings = () => (isFrenchLocale() ? STRINGS.fr : STRINGS.en);
  const rootPath = () => {
    const root = String(window.Shopify?.routes?.root || '/');
    return root.endsWith('/') ? root : `${root}/`;
  };
  const route = path => `${rootPath()}${String(path || '').replace(/^\//, '')}`;
  const currency = cart => String((cart && cart.currency) || window.DRIP?.shop?.currency || 'CAD').toUpperCase();
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'
  }[char]));

  function formatMoney(cents, code) {
    const amount = Number(cents || 0) / 100;
    const currencyCode = String(code || window.DRIP?.shop?.currency || 'CAD').trim().toUpperCase();
    try {
      const formatted = new Intl.NumberFormat(locale(), {
        style:'currency', currency:currencyCode, currencyDisplay:'narrowSymbol'
      }).format(amount);
      return formatted.includes(currencyCode) ? formatted : `${formatted} ${currencyCode}`;
    } catch (error) {
      if (window.Shopify && typeof window.Shopify.formatMoney === 'function') {
        const formatted = window.Shopify.formatMoney(Number(cents || 0), window.DRIP?.shop?.moneyFormat || '${{amount}}');
        return String(formatted).includes(currencyCode) ? formatted : `${formatted} ${currencyCode}`;
      }
      return `$${amount.toFixed(2)} ${currencyCode}`;
    }
  }

  function toast(message) {
    const node = document.getElementById('drip-toast');
    if (!node || !message) return;
    node.textContent = message;
    node.classList.add('is-visible');
    clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => node.classList.remove('is-visible'), 2600);
  }

  // One visible error slot per surface (drawer, full cart), cleared on success.
  function showError(message) {
    document.querySelectorAll('[data-cart-error]').forEach(node => {
      if (message) {
        node.textContent = message;
        node.hidden = false;
      } else {
        node.textContent = '';
        node.hidden = true;
      }
    });
    if (!message) return;
    const node = drawer.querySelector('[data-cart-error]');
    if (node && drawer.classList.contains('is-open')) {
      node.setAttribute('tabindex', '-1');
      node.focus({ preventScroll: false });
    }
  }

  function setBusy(busy) {
    drawer.classList.toggle('is-updating', busy);
    document.querySelectorAll('[data-cart-items]').forEach(node => node.setAttribute('aria-busy', busy ? 'true' : 'false'));
  }

  async function fetchCart(attempt = 0) {
    const suffix = attempt ? `?melato_refresh=${Date.now()}` : '';
    const response = await fetch(`${route('cart.js')}${suffix}`, {
      method:'GET',
      credentials:'same-origin',
      cache:'no-store',
      headers:{ Accept:'application/json', 'X-Requested-With':'XMLHttpRequest' }
    });
    if (!response.ok) {
      if (attempt < 1) return fetchCart(attempt + 1);
      throw new Error(`Cart request failed (${response.status}).`);
    }
    const payload = await response.json().catch(() => null);
    if (!payload || !Array.isArray(payload.items)) {
      if (attempt < 1) return fetchCart(attempt + 1);
      throw new Error('Cart response was invalid.');
    }
    return payload;
  }

  function openCart() {
    lastFocused = document.activeElement;
    drawer.hidden = false;
    drawer.removeAttribute('inert');
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden','false');
    overlay?.classList.add('is-visible');
    overlay?.setAttribute('aria-hidden','false');
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => drawer.querySelector('[data-cart-close],button,a,input,textarea,select')?.focus(), 40);
  }

  function closeCart() {
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden','true');
    drawer.setAttribute('inert','');
    overlay?.classList.remove('is-visible');
    overlay?.setAttribute('aria-hidden','true');
    document.body.style.overflow = '';
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  function updateChrome(cart) {
    lastCart = cart;
    const count = Number(cart?.item_count || 0);
    const code = currency(cart);
    const isFr = isFrenchLocale();
    const itemWord = isFr ? (count === 1 ? 'article' : 'articles') : (count === 1 ? 'item' : 'items');
    document.querySelectorAll('[data-cart-item-count],.cart-count,.mxh__bag-count').forEach(node => node.textContent = String(count));
    document.querySelectorAll('.mxh__bag').forEach(node => node.setAttribute('aria-label', isFr ? `Panier avec ${count} ${itemWord}` : `Cart with ${count} ${itemWord}`));
    drawer.querySelectorAll('[data-cart-subtotal],.cart-subtotal__amount').forEach(node => node.textContent = formatMoney(cart?.total_price || 0, code));
    document.querySelectorAll('[data-main-cart-subtotal]').forEach(node => node.textContent = formatMoney(cart?.total_price || 0, code));
    document.querySelectorAll('[data-checkout-btn],[data-main-cart-checkout],button[name="checkout"]').forEach(button => button.disabled = count === 0);
    drawer.querySelectorAll('[data-cart-footer]').forEach(node => { node.hidden = count === 0; });
    drawer.querySelectorAll('[data-cart-extras]').forEach(node => { node.hidden = count === 0; });
    const countLabel = drawer.querySelector('[data-cart-count-label]');
    if (countLabel) {
      const countSpan = countLabel.querySelector('[data-cart-item-count]');
      if (countSpan) {
        countSpan.textContent = String(count);
        const textNode = Array.from(countLabel.childNodes).find(node => node.nodeType === 3 && node.textContent.trim().length > 0);
        if (textNode) {
          textNode.textContent = ` ${itemWord}`;
        } else {
          countLabel.appendChild(document.createTextNode(` ${itemWord}`));
        }
      } else {
        countLabel.textContent = `${count} ${itemWord}`;
      }
    }
  }

  const emptyTemplate = drawer.querySelector('[data-cart-empty-template]');
  const initialEmptyMarkup = emptyTemplate?.innerHTML.trim() || (isFrenchLocale()
    ? '<div class="cart-drawer__empty"><p class="cart-drawer__empty-text">Votre panier est vide.</p><a href="/fr/collections/new-arrivals" class="melato-cart-cta">Découvrir les nouveautés</a></div>'
    : '<div class="cart-drawer__empty"><p class="cart-drawer__empty-text">Your cart is empty.</p><a href="/collections/new-arrivals" class="melato-cart-cta">Explore new arrivals</a></div>');

  // Mirror snippets/melato-cart-option.liquid and melato-cart-line-options.liquid.
  // Each line names the selected size and colour so two sizes of one product read
  // as separate lines, and a one-size line reads naturally with no empty size label.
  function lineOptionPairs(item, isFr) {
    const pairs = [];
    const raw = Array.isArray(item?.options_with_values) ? item.options_with_values : [];
    if (raw.length) {
      raw.forEach(option => pairs.push({
        name: String(option?.name ?? '').trim(),
        value: String(option?.value ?? option?.selected_value ?? '').trim()
      }));
    } else if (item?.variant_title && item.variant_title !== 'Default Title') {
      String(item.variant_title).split(' / ').forEach(value => pairs.push({ name:'', value:String(value).trim() }));
    }
    return pairs
      .filter(pair => pair.value && pair.value.toLowerCase() !== 'default title')
      .map(pair => {
        const valueDown = pair.value.toLowerCase();
        const nameDown = pair.name.toLowerCase();
        if (valueDown === 'one size') return { name:'', value: isFr ? STRINGS.fr.oneSize : STRINGS.en.oneSize };
        if (nameDown === 'title') return { name:'', value: pair.value };
        let name = pair.name;
        if (isFr) {
          if (nameDown === 'size') name = 'Taille';
          else if (nameDown === 'color' || nameDown === 'colour') name = 'Couleur';
        }
        return { name, value: pair.value };
      });
  }

  function renderLineOptions(item, isFr) {
    const pairs = lineOptionPairs(item, isFr);
    if (!pairs.length) return '';
    const markup = pairs.map((pair, index) => {
      const separator = index ? '<span class="cart-item__option-sep" aria-hidden="true">·</span>' : '';
      const label = pair.name ? `<span class="cart-item__option-name">${escapeHtml(pair.name)}</span> ` : '';
      const modifier = pair.name ? '' : ' cart-item__option--single';
      return `${separator}<span class="cart-item__option${modifier}">${label}<span class="cart-item__option-value">${escapeHtml(pair.value)}</span></span>`;
    }).join('');
    return `<span class="cart-item__variant" data-line-options>${markup}</span>`;
  }

  function renderItems(cart) {
    const host = drawer.querySelector('[data-cart-items],.cart-drawer__items');
    if (!host) return;
    if (!cart?.items?.length) {
      host.innerHTML = initialEmptyMarkup;
      return;
    }
    const code = currency(cart);
    const isFr = isFrenchLocale();
    const labels = strings();
    host.innerHTML = cart.items.map(item => {
      const title = escapeHtml(item.product_title || item.title || (isFr ? 'Article' : 'Product'));
      const url = escapeHtml(item.url || '#');
      const imageUrl = escapeHtml(item.image || item.featured_image?.url || '');
      const imageAlt = escapeHtml(item.featured_image?.alt || title);
      const image = imageUrl ? `<img class="cart-item__img" src="${imageUrl}" alt="${imageAlt}" width="88" height="110" loading="lazy" decoding="async">` : '';
      const key = escapeHtml(item.key || '');
      const variantId = escapeHtml(item.variant_id || '');
      const quantity = Math.max(0, Number(item.quantity || 0));
      const removeLabel = `${labels.remove} ${title}`;
      const qtyGroupLabel = isFr ? `Quantité pour ${title}` : `Quantity for ${title}`;
      return `<div class="cart-item" role="listitem" data-line-key="${key}" data-variant-id="${variantId}" data-line-quantity="${quantity}">
        <a href="${url}" class="cart-item__img-link" tabindex="-1" aria-hidden="true">${image}</a>
        <div class="cart-item__info">
          <div class="cart-item__top"><a href="${url}" class="cart-item__title">${title}</a><button class="cart-item__remove" type="button" aria-label="${removeLabel}" data-remove-line="${key}">×</button></div>
          ${renderLineOptions(item, isFr)}
          <div class="cart-item__footer">
            <div class="qty-stepper" role="group" aria-label="${qtyGroupLabel}">
              <button class="qty-stepper__btn" type="button" aria-label="${labels.decrease}" data-qty-change="-1" data-line-key="${key}">−</button>
              <input class="qty-stepper__value" type="number" value="${quantity}" min="0" step="1" inputmode="numeric" aria-label="${qtyGroupLabel}" data-line-key="${key}">
              <button class="qty-stepper__btn" type="button" aria-label="${labels.increase}" data-qty-change="1" data-line-key="${key}">+</button>
            </div>
            <span class="price" data-line-price="${key}">${formatMoney(item.final_line_price ?? item.line_price, code)}</span>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  async function syncMainCartPage() {
    const mainCart = document.querySelector('[data-main-cart-section]');
    if (!mainCart) return true;
    const seq = ++syncSeq;
    try {
      const response = await fetch(`${route('cart')}?melato_refresh=${Date.now()}`, {
        method:'GET',
        credentials:'same-origin',
        cache:'no-store',
        headers:{ Accept:'text/html', 'X-Requested-With':'XMLHttpRequest' }
      });
      if (!response.ok) throw new Error(`Cart page request failed (${response.status}).`);
      const text = await response.text();
      if (seq !== syncSeq) return true;
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const incoming = doc.querySelector('[data-main-cart-section]');
      if (!incoming) return false;
      mainCart.innerHTML = incoming.innerHTML;
      document.querySelectorAll('[data-main-cart-items]').forEach(node => node.setAttribute('aria-busy', 'false'));
      return true;
    } catch (error) {
      console.warn('Melato main cart sync:', error);
      if (document.querySelector('[data-main-cart-section]')) showError(strings().syncError);
      return false;
    }
  }

  function renderCart(cart) {
    renderItems(cart);
    updateChrome(cart);
  }

  async function updateLine(key, quantity) {
    if (!key) return;
    const next = Math.max(0, Math.floor(Number(quantity) || 0));
    const seq = ++requestSeq;
    setBusy(true);
    try {
      const response = await fetch(route('cart/change.js'), {
        method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json',Accept:'application/json','X-Requested-With':'XMLHttpRequest'},
        body:JSON.stringify({id:key,quantity:next})
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.description || payload.message || strings().updateError);
      if (seq < appliedSeq) return;
      appliedSeq = seq;
      showError('');
      renderCart(payload);
      await syncMainCartPage();
      window.dispatchEvent(new CustomEvent('cart:updated',{detail:{cart:payload}}));
    } catch (error) {
      console.error('Melato cart update:', error);
      const message = error.message || strings().updateError;
      toast(message);
      if (seq >= appliedSeq) {
        appliedSeq = seq;
        // Re-read Shopify's cart so the displayed quantities and totals never
        // drift from what the server actually accepted.
        try {
          const cart = await fetchCart();
          renderCart(cart);
        } catch (refreshError) {
          console.error('Melato cart refresh:', refreshError);
        }
        await syncMainCartPage();
        showError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  function isProductAddForm(form) {
    if (!form) return false;
    const action = form.getAttribute('action') || '';
    const hasVariant = Boolean(form.querySelector('[name="id"]'));
    const hasAdd = Boolean(form.querySelector('[name="add"],[data-pdp-atc],[data-atc-btn]'));
    return action.includes('/cart/add') || form.matches('.pdp-form,.melato-clean-product__form,[data-product-form]') || (hasVariant && hasAdd);
  }

  function setButtonLoading(button, loading) {
    if (!button) return;
    if (loading) {
      button.dataset.melatoOriginalText = button.textContent || '';
      button.dataset.melatoWasDisabled = button.disabled ? 'true' : 'false';
      button.disabled = true;
      button.classList.add('is-loading');
      button.textContent = isFrenchLocale() ? 'Ajout…' : 'Adding';
    } else {
      button.classList.remove('is-loading');
      button.textContent = button.dataset.melatoOriginalText || (isFrenchLocale() ? 'Ajouter au panier' : 'Add to cart');
      button.disabled = button.dataset.melatoWasDisabled === 'true';
    }
  }

  async function addForm(form, submitter) {
    if (pendingForms.has(form)) return;
    const id = form.querySelector('[name="id"]');
    if (!id?.value) {
      toast(strings().selectOption);
      return;
    }
    pendingForms.add(form);
    const button = submitter?.matches?.('button,input[type="submit"]') ? submitter : form.querySelector('[name="add"],[data-pdp-atc],[data-atc-btn]');
    setButtonLoading(button, true);
    try {
      const data = new FormData(form);
      if (!data.get('quantity')) data.set('quantity','1');
      const response = await fetch(route('cart/add.js'), {
        method:'POST', credentials:'same-origin', headers:{Accept:'application/json','X-Requested-With':'XMLHttpRequest'}, body:data
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.description || payload.message || strings().addError);
      const cart = await fetchCart();
      showError('');
      renderCart(cart);
      openCart();
      toast(strings().added);
      await syncMainCartPage();
      window.dispatchEvent(new CustomEvent('cart:updated',{detail:{cart}}));
    } catch (error) {
      console.error('Melato add to cart:', error);
      const message = error.message || strings().addError;
      toast(message);
      // Keep the failure visible: open the bag, refresh it from Shopify, and
      // print the server message in the bag error slot.
      try {
        const cart = await fetchCart();
        renderCart(cart);
      } catch (refreshError) {
        console.error('Melato cart refresh after add failure:', refreshError);
      }
      openCart();
      showError(message);
    } finally {
      pendingForms.delete(form);
      setButtonLoading(button, false);
    }
  }

  function trapTab(event) {
    const nodes = Array.from(drawer.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(node => !node.hidden && node.offsetParent !== null);
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function lineKeyFrom(node) {
    return node?.dataset?.lineKey || node?.dataset?.line || node?.closest?.('[data-line-key]')?.dataset.lineKey || '';
  }

  document.addEventListener('submit', event => {
    const form = event.target;
    if (form.matches?.('[data-cart-checkout-form], #cart-form') || form.querySelector?.('button[name="checkout"]')) {
      const note = drawer.querySelector('[data-note-input]');
      const hidden = form.querySelector('[data-note-hidden]');
      if (note && hidden) hidden.value = note.value;
      showError('');
      return;
    }
    if (!isProductAddForm(form) || event.defaultPrevented) return;
    const submitter = event.submitter || document.activeElement;
    if (submitter?.closest?.('.shopify-payment-button,.shopify-payment-button__button')) return;
    event.preventDefault();
    addForm(form, submitter);
  });

  document.addEventListener('click', event => {
    const opener = event.target.closest('[data-cart-open],[data-cart-toggle],.mxh__bag');
    if (opener && !opener.closest('.cart-drawer')) {
      event.preventDefault();
      fetchCart().then(cart => {
        renderCart(cart);
        openCart();
      }).catch(error => {
        // Never paint a large failure toast over editorial content. If the AJAX
        // endpoint genuinely fails after retry, fall back to Shopify's cart page.
        console.error('Melato cart open:', error);
        window.location.assign(route('cart'));
      });
      return;
    }

    if (event.target.closest('[data-cart-close]')) { event.preventDefault(); closeCart(); return; }

    const quantityButton = event.target.closest('[data-qty-change]');
    if (quantityButton?.closest('.cart-drawer, [data-main-cart-section]')) {
      event.preventDefault();
      const row = quantityButton.closest('.cart-item');
      const key = lineKeyFrom(quantityButton);
      const input = row?.querySelector('.qty-stepper__value');
      const current = Number(input?.value ?? row?.dataset.lineQuantity ?? 0);
      updateLine(key, Math.max(0, current + Number(quantityButton.dataset.qtyChange || 0)));
      return;
    }

    const removeButton = event.target.closest('[data-remove-line]');
    if (removeButton?.closest('.cart-drawer, [data-main-cart-section]')) {
      event.preventDefault();
      updateLine(removeButton.dataset.removeLine || removeButton.closest('[data-line-key]')?.dataset.lineKey, 0);
      return;
    }

    const noteToggle = event.target.closest('.cart-note-toggle');
    if (noteToggle?.closest('.cart-drawer')) {
      const field = drawer.querySelector('#cart-note-field');
      const expanded = noteToggle.getAttribute('aria-expanded') === 'true';
      noteToggle.setAttribute('aria-expanded', String(!expanded));
      if (field) { field.hidden = expanded; field.setAttribute('aria-hidden', String(expanded)); }
    }
  });

  // Quantity edits can happen in the drawer or on the full cart page. One
  // document-level handler keeps both surfaces on the same AJAX path.
  document.addEventListener('change', event => {
    const quantityInput = event.target.closest('.qty-stepper__value');
    if (quantityInput) {
      if (!quantityInput.closest('.cart-drawer, [data-main-cart-section]')) return;
      updateLine(lineKeyFrom(quantityInput), quantityInput.value);
      return;
    }
    const note = event.target.closest('[data-note-input]');
    if (note) {
      const hidden = drawer.querySelector('[data-note-hidden]');
      if (hidden) hidden.value = note.value;
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    const quantityInput = event.target.closest('.qty-stepper__value');
    if (!quantityInput || !quantityInput.closest('.cart-drawer, [data-main-cart-section]')) return;
    event.preventDefault();
    updateLine(lineKeyFrom(quantityInput), quantityInput.value);
  });

  drawer.addEventListener('input', event => {
    const note = event.target.closest('[data-note-input]');
    if (!note) return;
    const hidden = drawer.querySelector('[data-note-hidden]');
    if (hidden) hidden.value = note.value;
  });

  overlay?.addEventListener('click', closeCart);
  document.addEventListener('keydown', event => {
    if (!drawer.classList.contains('is-open')) return;
    if (event.key === 'Escape') { event.preventDefault(); closeCart(); }
    else if (event.key === 'Tab') trapTab(event);
  });

  // Small public surface for other storefront modules and QA.
  window.MelatoCart = {
    open: openCart,
    close: closeCart,
    refresh: async () => {
      const cart = await fetchCart();
      renderCart(cart);
      return cart;
    },
    updateLine,
    get cart() { return lastCart; }
  };
})();
