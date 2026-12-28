/* Home page interactions: the four stages, the career path, the skills network and
   the tilting mock-ups. Without this script everything is simply shown. */
(function () {
  'use strict';

  var all = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Approach: scroll through the steps on a computer, tap them on a phone ---------- */
  var method = document.querySelector('.method');
  if (method) {
    var steps = all('.step', method);
    var tabs = all('.method-tabs button', method);
    var current = -1;
    var pick = function (i) {
      if (i === current) return;
      current = i;
      steps.forEach(function (s, n) { s.classList.toggle('on', n === i); });
      tabs.forEach(function (b, n) { b.setAttribute('aria-pressed', String(n === i)); });
      if (window.livingMap) window.livingMap.set('method', steps[i].getAttribute('data-mode'));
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

  /* ---------- Career path: the gold line is drawn as you read ---------- */
  var journey = document.querySelector('.journey');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (journey && !calm) {
    var stops = all(':scope > li', journey);
    var fill = function () {
      var r = journey.getBoundingClientRect();
      var across = window.matchMedia('(min-width: 1000px)').matches;
      var done = across ? (window.innerHeight * 0.92 - r.top) / (window.innerHeight * 0.55)
        : (window.innerHeight * 0.8 - r.top) / Math.max(1, r.height);
      done = Math.max(0, Math.min(1, done));
      journey.style.setProperty('--fill', done.toFixed(3));
      stops.forEach(function (li, n) { li.classList.toggle('reached', done >= n / stops.length); });
    };
    window.addEventListener('scroll', function () { window.requestAnimationFrame(fill); }, { passive: true });
    window.addEventListener('resize', fill);
    fill();
  } else if (journey) {
    all(':scope > li', journey).forEach(function (li) { li.classList.add('reached'); });
  }

  /* ---------- Skills: lines join each piece of work to the skills it used ---------- */
  var net = document.querySelector('.net');
  if (net) {
    var filter = net.querySelector('.caps-filter');
    var proofs = all('button', filter);
    var skills = all('.cap-group .skill', net);
    var svg = net.querySelector('.net-lines');
    var status = document.getElementById('capsStatus');
    var wideNet = window.matchMedia('(min-width: 1000px)');
    var chosen = { proof: null, skill: null };
    var usedIn = function (li) { return li.getAttribute('data-in').split(' ').filter(Boolean); };

    filter.hidden = false;
    var lede = document.querySelector('.caps-lede');
    if (lede) lede.hidden = false;
    skills.forEach(function (li) {                       // each skill becomes a button
      var label = li.firstElementChild;
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      while (li.firstChild) button.appendChild(li.firstChild);
      li.appendChild(button);
      button.addEventListener('click', function () {
        chosen = { proof: null, skill: chosen.skill === li ? null : li };
        render(true);
      });
      label.style.padding = '0';
    });
    proofs.forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-where');
        chosen = { proof: chosen.proof === key ? null : key, skill: null };
        render(true);
      });
    });

    var pairs = function () {
      var out = [];
      proofs.forEach(function (b) {
        var key = b.getAttribute('data-where');
        skills.forEach(function (li) {
          var on = chosen.proof ? chosen.proof === key && usedIn(li).indexOf(key) !== -1
            : chosen.skill === li && usedIn(li).indexOf(key) !== -1;
          if (on) out.push([b, li]);
        });
      });
      return out;
    };
    // Circuit-style lines to each card that has a match. They run in the gaps, never across words.
    var groups = all('.cap-group', net);
    var draw = function () {
      svg.textContent = '';
      var linked = pairs();
      groups.forEach(function (g) { g.classList.toggle('linked', linked.some(function (p) { return g.contains(p[1]); })); });
      if (!wideNet.matches) return;
      var box = net.getBoundingClientRect();
      var at = function (el) {
        var r = el.getBoundingClientRect();
        return { left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, mid: (r.left + r.right) / 2 - box.left, bottom: r.bottom - box.top };
      };
      var grid = groups.map(at);
      var bus = grid[0].top - 30;
      var gapX = (grid[1].left - grid[0].right) / 2;
      var done = {};
      linked.forEach(function (pair) {
        var n = groups.indexOf(pair[1].closest('.cap-group'));
        var from = at(pair[0]);
        var key = from.mid + ':' + n;
        if (done[key]) return;
        done[key] = true;
        var to = grid[n], d = 'M' + from.mid + ' ' + from.bottom + 'V' + bus;
        if (to.top > grid[0].top + 5) {                       // second row: go down a gap first
          var gutter = n % 3 === 0 ? to.right + gapX : to.left - gapX;
          var above = Math.max.apply(null, grid.slice(0, 3).map(function (g) { return g.bottom; }));
          d += 'H' + gutter + 'V' + (above + to.top) / 2;
        }
        d += 'H' + to.mid + 'V' + to.top;
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
      });
    };
    var render = function (announce) {
      var linked = pairs();
      var any = Boolean(chosen.proof || chosen.skill);
      skills.forEach(function (li) {
        var hit = chosen.skill === li || linked.some(function (p) { return p[1] === li; });
        li.classList.toggle('match', hit);
        li.classList.toggle('miss', any && !hit);
        li.firstElementChild.setAttribute('aria-pressed', String(chosen.skill === li));
      });
      proofs.forEach(function (b) {
        var key = b.getAttribute('data-where');
        var on = chosen.proof === key || Boolean(chosen.skill && usedIn(chosen.skill).indexOf(key) !== -1);
        b.setAttribute('aria-pressed', String(on));
      });
      draw();
      if (!announce) return;
      if (chosen.proof) status.textContent = linked.length + ' skills used in this work';
      else if (chosen.skill) status.textContent = linked.length ? 'Used in ' + linked.map(function (p) { return p[0].textContent; }).join(', ') : 'Still developing';
      else status.textContent = 'Showing all skills';
    };
    chosen.proof = 'payments';                           // show how it works straight away
    render(false);
    if (window.ResizeObserver) new ResizeObserver(draw).observe(net);
    if (document.fonts) document.fonts.ready.then(draw);
  }

  /* ---------- Mock-ups lean towards the pointer ---------- */
  if (!calm && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    all('.project').forEach(function (card) {
      var stage = card.querySelector('.product-stage');
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        stage.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 12).toFixed(2) + 'deg');
        stage.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 7).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        stage.style.removeProperty('--rx');
        stage.style.removeProperty('--ry');
      });
    });
  }
})();
