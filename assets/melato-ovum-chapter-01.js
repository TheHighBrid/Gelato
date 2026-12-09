/**
 * MELATO / OVUM CHAPTER I — campaign product selection.
 *
 * The add-to-cart request itself is owned by the existing Melato cart drawer.
 * This module only keeps the native variant select, price and availability
 * control in sync so the no-JavaScript form remains the canonical control.
 */
(() => {
  'use strict';

  const SELECTOR = '[data-ovum-quick-add]';

  function textFor(locale, key) {
    const french = String(locale || '').toLowerCase().startsWith('fr');
    const strings = {
      add: french ? 'Ajouter au panier' : 'Add to cart',
      soldOut: french ? 'Rupture de stock' : 'Sold out',
    };
    return strings[key];
  }

  function initCard(card) {
    if (!card || card.dataset.ovumReady === 'true') return;
    card.dataset.ovumReady = 'true';

    const select = card.querySelector('[data-ovum-variant-select]');
    const price = card.querySelector('[data-ovum-price]');
    const compare = card.querySelector('[data-ovum-compare]');
    const button = card.querySelector('[data-ovum-atc]');
    const image = card.querySelector('[data-ovum-image]');
    const status = card.querySelector('[data-ovum-status]');
    if (!select) return;

    const locale = document.documentElement.lang || 'en';

    function sync() {
      const option = select.options[select.selectedIndex];
      if (!option) return;

      const available = option.dataset.available === 'true';
      const nextPrice = option.dataset.price || '';
      const nextCompare = option.dataset.compare || '';

      if (price && nextPrice) price.textContent = nextPrice;

      if (compare) {
        const showCompare = Boolean(nextCompare) && nextCompare !== nextPrice;
        compare.textContent = showCompare ? nextCompare : '';
        compare.hidden = !showCompare;
      }

      if (button) {
        button.disabled = !available;
        button.textContent = available ? textFor(locale, 'add') : textFor(locale, 'soldOut');
        button.setAttribute('aria-disabled', String(!available));
      }

      if (status) {
        const title = option.dataset.variantTitle || '';
        status.textContent = available ? title : `${title} — ${textFor(locale, 'soldOut')}`;
      }

      if (image && option.dataset.image) {
        image.src = option.dataset.image;
        image.removeAttribute('srcset');
      }
    }

    select.addEventListener('change', sync);
    sync();
  }

  function init(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll(SELECTOR).forEach(initCard);
  }

  // Exposed for Shopify's section editor, where a newly inserted section may
  // reuse this already-loaded module without re-evaluating the script tag.
  window.MelatoOvumChapter = { init };

  if (window.__melatoOvumChapterLoaded) return;
  window.__melatoOvumChapterLoaded = true;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init(document));
  } else {
    init(document);
  }

  document.addEventListener('shopify:section:load', event => init(event.target));
})();
