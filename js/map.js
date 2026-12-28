/* The Living Systems Map: controls and explanations, on top of the flat drawing
   in the page. Where the device can manage it, js/three/map.js then draws the
   same map in 3D. Everything here also works without 3D. */
(function () {
  'use strict';

  var dataEl = document.getElementById('mapData');
  if (!dataEl) return;
  var data = JSON.parse(dataEl.textContent);
  var all = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var maps = all('[data-map]');
  var view3d = null;

  var viewOf = function (el) {
    var id = el.getAttribute('data-view');
    return data.views.filter(function (v) { return v.id === id; })[0];
  };
  var say = function (el, text) { el.querySelector('.map-say').textContent = text; };
  var press = function (buttons, on) {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(on(b))); });
  };

  function setMode(el, mode) {
    el.setAttribute('data-mode', mode);
    say(el, viewOf(el).say[mode]);
    press(all('.map-node', el), function () { return false; });
    var step = el.querySelector('.map-step');
    if (step) step.textContent = data.next[mode];
    if (view3d) view3d.update(el);
  }

  maps.forEach(function (el) {
    var controls = el.querySelector('.map-controls');
    if (controls) controls.hidden = false;

    el.addEventListener('click', function (e) {
      var button = e.target.closest('button');
      if (!button || !el.contains(button)) return;
      if (button.classList.contains('map-node')) {
        var node = viewOf(el).nodes.filter(function (n) { return n.id === button.getAttribute('data-id'); })[0];
        press(all('.map-node', el), function (b) { return b === button; });
        say(el, node.label + ': ' + node.text);
        if (view3d) view3d.update(el);
      } else if (button.classList.contains('map-tab')) {
        el.setAttribute('data-view', button.getAttribute('data-view'));
        press(all('.map-tab', el), function (b) { return b === button; });
        all('.map-view', el).forEach(function (v) { v.hidden = v.getAttribute('data-view') !== el.getAttribute('data-view'); });
        setMode(el, 'follow');
      } else if (button.classList.contains('map-step')) {
        var order = ['follow', 'snag', 'fix', 'work'];
        setMode(el, order[(order.indexOf(el.getAttribute('data-mode')) + 1) % order.length]);
      }
    });
  });

  // js/home.js moves the second map through its stages as the page scrolls.
  window.livingMap = {
    set: function (name, mode) {
      maps.forEach(function (el) {
        if (el.getAttribute('data-map') === name && el.getAttribute('data-mode') !== mode) setMode(el, mode);
      });
    }
  };

  /* ---------- The 3D version ---------- */
  if (!window.IntersectionObserver || !window.ResizeObserver) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var capable = function () {
    try {
      return Boolean(document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }));
    } catch (err) { return false; }
  };
  var started = false;
  var signs = ['pointerdown', 'touchstart', 'keydown', 'scroll'];
  var start = function () {
    if (started) return;
    started = true;
    signs.forEach(function (type) { window.removeEventListener(type, start); });
    if (!capable()) return;
    import('/js/three/map.js')
      .then(function (m) { view3d = m.default(data, maps); })
      .catch(function () { /* the flat drawing stays */ });
  };
  var idle = function () {
    if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 1500 });
    else window.setTimeout(start, 400);
  };
  // Wide screens load it once the page has settled; phones wait for the first touch or scroll.
  signs.forEach(function (type) { window.addEventListener(type, start, { passive: true }); });
  if (window.matchMedia('(min-width: 900px)').matches) {
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);
  }
  if (window.scrollY > 0) start();
})();
