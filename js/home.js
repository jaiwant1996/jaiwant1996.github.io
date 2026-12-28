/* Home page interactions: the leaning blocks, the four steps and the skills filter.
   Without this script every step and skill is simply shown. */
(function () {
  'use strict';

  var all = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Opening: the blocks lean a little towards the pointer ---------- */
  var intro = document.querySelector('.intro');
  var stack = document.querySelector('.bring ul');
  if (intro && stack && window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
    intro.addEventListener('pointermove', function (e) {
      var r = stack.getBoundingClientRect();
      var x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / r.width));
      var y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / r.height));
      stack.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg');
      stack.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg');
    });
    intro.addEventListener('pointerleave', function () { stack.style.removeProperty('--rx'); stack.style.removeProperty('--ry'); });
  }

  /* ---------- Approach: scroll through the steps on a computer, tap them on a phone ---------- */
  var method = document.querySelector('.method');
  if (method) {
    var scene = method.querySelector('.pay');
    var steps = all('.step', method);
    var tabs = all('.method-tabs button', method);
    var current = -1;
    var pick = function (i) {
      if (i === current) return;
      current = i;
      steps.forEach(function (s, n) { s.classList.toggle('on', n === i); });
      tabs.forEach(function (b, n) { b.setAttribute('aria-pressed', String(n === i)); });
      scene.setAttribute('data-mode', steps[i].getAttribute('data-mode'));
    };
    tabs.forEach(function (b, i) { b.addEventListener('click', function () { pick(i); }); });

    var wide = window.matchMedia('(min-width: 900px)');
    // The step nearest the middle of the screen is the current one.
    var follow = function () {
      if (!wide.matches) return;
      var middle = window.innerHeight * 0.52, best = 0, gap = Infinity;
      steps.forEach(function (s, n) {
        var r = s.getBoundingClientRect();
        var d = Math.abs((r.top + r.bottom) / 2 - middle);
        if (d < gap) { gap = d; best = n; }
      });
      pick(best);
    };
    var layout = function () {
      method.classList.toggle('scrolly', wide.matches);
      method.classList.toggle('tabbed', !wide.matches);
      method.querySelector('.method-tabs').hidden = wide.matches;
      current = -1;
      if (wide.matches) follow(); else pick(0);
    };
    wide.addEventListener('change', layout);
    window.addEventListener('scroll', function () { window.requestAnimationFrame(follow); }, { passive: true });
    layout();
  }

  /* ---------- Skills: show where each was used ---------- */
  var filter = document.querySelector('.caps-filter');
  if (filter) {
    var buttons = all('button', filter);
    var items = all('.cap-group li');
    var status = document.getElementById('capsStatus');
    filter.hidden = false;
    var lede = document.querySelector('.caps-lede');
    if (lede) lede.hidden = false;
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        var where = b.getAttribute('data-where');
        var count = 0;
        buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        items.forEach(function (li) {
          var hit = where !== '' && li.getAttribute('data-in').split(' ').indexOf(where) !== -1;
          li.classList.toggle('match', hit);
          li.classList.toggle('miss', where !== '' && !hit);
          if (hit) count++;
        });
        status.textContent = where ? count + ' skills used in ' + b.textContent : 'Showing all skills';
      });
    });
  }
})();
