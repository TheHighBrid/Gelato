(function () {
  'use strict';
  if (window.MelatoCampaignEntrance) return;
  var instances = new WeakMap();
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function init(root) {
    if (instances.has(root)) return;
    var video = root.querySelector('[data-mc-video]');
    var button = root.querySelector('[data-mc-motion]');
    if (!video || !button) return;
    var pausedByUser = false;
    var failed = false;
    function sync() {
      if (motion.matches || failed || document.hidden || pausedByUser) {
        video.pause();
        if (motion.matches || failed) video.classList.remove('is-playing');
        button.hidden = motion.matches || failed;
        button.textContent = button.dataset.play;
        return;
      }
      if (!video.getAttribute('src')) {
        var mobile = window.matchMedia('(max-width: 749px)').matches;
        var source = mobile && video.dataset.mobileSrc || video.dataset.src;
        if (!/^https:\/\//i.test(source || '')) { failed = true; sync(); return; }
        video.src = source;
        video.muted = true;
      }
      button.hidden = false;
      var play = video.play();
      if (play && play.catch) play.catch(function () {
        button.textContent = button.dataset.play;
      });
    }
    function playing() {
      if (motion.matches || pausedByUser || document.hidden) { sync(); return; }
      video.classList.add('is-playing');
      button.textContent = button.dataset.pause;
    }
    function error() { failed = true; sync(); }
    function toggle() {
      pausedByUser = !video.paused;
      sync();
    }
    video.addEventListener('playing', playing);
    video.addEventListener('error', error);
    button.addEventListener('click', toggle);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    instances.set(root, function () {
      video.pause();
      video.removeEventListener('playing', playing);
      video.removeEventListener('error', error);
      button.removeEventListener('click', toggle);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      instances.delete(root);
    });
    sync();
  }
  function scan(scope) {
    if (scope.matches && scope.matches('[data-mc-entrance]')) init(scope);
    scope.querySelectorAll('[data-mc-entrance]').forEach(init);
  }
  window.MelatoCampaignEntrance = true;
  scan(document);
  document.addEventListener('shopify:section:load', function (event) { scan(event.target); });
  document.addEventListener('shopify:section:unload', function (event) {
    var roots = event.target.matches('[data-mc-entrance]') ? [event.target] : event.target.querySelectorAll('[data-mc-entrance]');
    roots.forEach(function (root) { var dispose = instances.get(root); if (dispose) dispose(); });
  });
}());
