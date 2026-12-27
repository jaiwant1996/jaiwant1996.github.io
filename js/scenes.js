/* 3D scenes (three.js) are an extra, so they must not slow down reading.
   - Nothing loads without a graphics chip, or if the visitor is saving data.
   - The network behind the headline is for computers only.
   - Diagrams and charts load once the visitor first scrolls, touches or types.
   Without them the page shows the same information flat. */
(function () {
  'use strict';

  var hosts = Array.prototype.slice.call(document.querySelectorAll('[data-scene]'));
  if (!hosts.length || !window.IntersectionObserver || !window.ResizeObserver) return;
  if (navigator.connection && navigator.connection.saveData) return;

  var computer = window.matchMedia('(min-width: 900px) and (pointer: fine)').matches;
  hosts = hosts.filter(function (el) { return el.getAttribute('data-scene') !== 'hero' || computer; });
  if (!hosts.length) return;

  var fast = function () {
    try {
      return Boolean(document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }));
    } catch (err) { return false; }
  };
  var load = function (el) {
    import('/js/three/' + el.getAttribute('data-scene') + '.js')
      .then(function (m) { m.default(el); })
      .catch(function () { /* the flat version stays */ });
  };
  var watch = function (list) {
    if (!list.length || !fast()) return;
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        seen.unobserve(entry.target);
        load(entry.target);
      });
    }, { rootMargin: '150px' });
    list.forEach(function (el) { seen.observe(el); });
  };
  var idle = function (fn) {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 2000 });
    else window.setTimeout(fn, 300);
  };

  var isHero = function (el) { return el.getAttribute('data-scene') === 'hero'; };
  var onLoad = function () { idle(function () { watch(hosts.filter(isHero)); }); };
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad);

  var signs = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'scroll'];
  var started = false;
  var begin = function () {
    if (started) return;
    started = true;
    signs.forEach(function (type) { window.removeEventListener(type, begin); });
    idle(function () { watch(hosts.filter(function (el) { return !isHero(el); })); });
  };
  signs.forEach(function (type) { window.addEventListener(type, begin, { passive: true }); });
  if (window.scrollY > 0) begin();
})();
