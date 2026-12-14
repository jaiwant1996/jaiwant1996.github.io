/* Interactive / 3D layer for the home page. Vanilla, deferred, no dependencies.
   - 3D pointer tilt on the portrait, the project tiles and the two hero cards (mouse-like devices only)
   - cursor-following dot grid in the hero
   - the "Tools I work with" list becomes a draggable 3D logo sphere
   - the "path so far" timeline lights up as it scrolls into view
   Under prefers-reduced-motion nothing here moves: the timeline just shows fully lit and the tools stay a plain grid. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var root = document.documentElement;

  /* ---------- Timeline ---------- */
  var path = document.querySelector('.path-line');
  if (path) {
    var steps = Array.prototype.slice.call(path.children);
    if (reduced || !('IntersectionObserver' in window)) {
      steps.forEach(function (li) { li.classList.add('is-lit'); });
    } else {
      root.classList.add('fx');
      var lit = 0;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('is-lit');
          io.unobserve(e.target);
          path.style.setProperty('--lit', ++lit);
        });
      }, { threshold: 0.7 });
      steps.forEach(function (li) { io.observe(li); });
    }
  }

  if (reduced) return;

  /* ---------- Pointer tilt ---------- */
  function tilt(el, max) {
    var rect, raf = 0, rx = 0, ry = 0, active = false;
    function apply() {
      raf = 0;
      el.style.setProperty('--rx', rx.toFixed(2) + 'deg');
      el.style.setProperty('--ry', ry.toFixed(2) + 'deg');
    }
    el.addEventListener('pointerenter', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      rect = el.getBoundingClientRect();
      active = true;
      el.classList.add('fx-tilt', 'is-tilting');
    });
    el.addEventListener('pointermove', function (e) {
      if (!active) return;
      var x = (e.clientX - rect.left) / rect.width;
      var y = (e.clientY - rect.top) / rect.height;
      ry = (x - 0.5) * 2 * max;
      rx = -(y - 0.5) * 2 * max;
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      if (!raf) raf = requestAnimationFrame(apply);
    });
    el.addEventListener('pointerleave', function () {
      active = false; rx = ry = 0;
      el.classList.remove('is-tilting');
      if (!raf) raf = requestAnimationFrame(apply);
    });
  }

  if (fine) {
    var photo = document.querySelector('.hero-photo');
    if (photo) tilt(photo, 9);
    document.querySelectorAll('.pj-tile--linked').forEach(function (t) { tilt(t, 3.5); });
    document.querySelectorAll('.proofs li').forEach(function (t) { tilt(t, 4); });

    /* ---------- Hero: bright dots follow the cursor ---------- */
    var hero = document.querySelector('.hero');
    if (hero) {
      var hraf = 0, hx = 0, hy = 0;
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        hx = e.clientX - r.left; hy = e.clientY - r.top;
        hero.classList.add('is-active');
        if (!hraf) hraf = requestAnimationFrame(function () {
          hraf = 0;
          hero.style.setProperty('--mx', hx + 'px');
          hero.style.setProperty('--my', hy + 'px');
        });
      });
      hero.addEventListener('pointerleave', function () { hero.classList.remove('is-active'); });
    }
  }

  /* ---------- Logo sphere ---------- */
  var stage = document.getElementById('toolsStage');
  var list = stage && stage.querySelector('ul');
  if (list && list.children.length > 3) {
    var items = Array.prototype.slice.call(list.children);
    var n = items.length;
    var pts = items.map(function (_, i) {            // evenly spread points on a unit sphere
      var phi = Math.acos(1 - 2 * (i + 0.5) / n);
      var th = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
      return [Math.cos(th) * Math.sin(phi), Math.sin(th) * Math.sin(phi), Math.cos(phi)];
    });
    stage.classList.add('is-sphere');

    var radius = 0;
    function measure() { radius = stage.clientWidth * 0.36; }
    measure();
    window.addEventListener('resize', measure);

    var ax = 0.35, ay = 0, vx = 0, vy = 0, base = 0.006;
    var dragging = false, lastX = 0, lastY = 0, running = false, visible = false;

    function frame() {
      if (!dragging) {
        vy += (base - vy) * 0.03;      // ease back to the slow idle spin
        vx *= 0.94;
      }
      ay += vy; ax += vx;
      var cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      for (var i = 0; i < n; i++) {
        var p = pts[i];
        var x1 = p[0] * cy + p[2] * sy;
        var z1 = -p[0] * sy + p[2] * cy;
        var y2 = p[1] * cx - z1 * sx;
        var z2 = p[1] * sx + z1 * cx;
        items[i].style.transform = 'translate3d(' + (x1 * radius).toFixed(1) + 'px,' + (y2 * radius).toFixed(1) + 'px,' + (z2 * radius).toFixed(1) + 'px)';
        items[i].style.opacity = (0.32 + 0.68 * (z2 + 1) / 2).toFixed(2);
      }
      if (visible && !document.hidden) requestAnimationFrame(frame); else running = false;
    }
    function kick() { if (!running) { running = true; requestAnimationFrame(frame); } }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }).observe(stage);
    } else { visible = true; kick(); }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) kick(); });

    stage.addEventListener('pointerdown', function (e) {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      vy = dx * 0.012; vx = -dy * 0.012;
      ay += vy; ax += vx;
    });
    function release() { dragging = false; }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
  }
})();
