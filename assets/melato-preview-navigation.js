(function () {
  'use strict';

  function previewUrl(href, current) {
    var base, url;
    try {
      base = new URL(current);
      url = new URL(href, base);
    } catch (_) { return null; }
    var active = base.searchParams.get('view');
    if (active !== 'pimp-my-website' && active !== 'pimp-my-website-rack') return null;
    if (url.origin !== base.origin || !/^https?:$/.test(url.protocol)) return null;
    if (!href || href.charAt(0) === '#' || url.pathname === base.pathname && url.search === base.search && url.hash) return null;
    var path = url.pathname.replace(/^\/(?:en|fr)(?=\/|$)/, '') || '/';
    var view;
    if (/^\/collections\/rack\/?$/.test(path)) view = 'pimp-my-website-rack';
    else if (/^\/(?:collections\/[^/]+\/)?products\/[^/]+\/?$/.test(path) ||
      /^\/collections\/[^/]+\/?$/.test(path) ||
      /^\/pages\/living-lookbook\/?$/.test(path) ||
      /^\/cart\/?$/.test(path) || path === '/') view = 'pimp-my-website';
    if (!view) return null;
    var existing = url.searchParams.get('view');
    if (existing && existing !== 'pimp-my-website' && existing !== 'pimp-my-website-rack') return null;
    url.searchParams.set('view', view);
    return url.href;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = previewUrl;
  if (typeof document === 'undefined' || window.MelatoPreviewNavigation) return;
  window.MelatoPreviewNavigation = true;

  function update(link) {
    if (!link || link.hasAttribute('download') || link.hasAttribute('data-no-preview')) return;
    var href = link.getAttribute('href');
    if (!href) return;
    var next = previewUrl(href, window.location.href);
    if (next) link.setAttribute('href', next);
  }
  function scan() { document.querySelectorAll('a[href]').forEach(update); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan, { once: true });
  else scan();
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (link) update(link);
  }, true);
}());
