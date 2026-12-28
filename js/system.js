/* The same system, drawn twice on the home page: at the top it sorts itself out
   of a tangle, and in "Approach" it shows one step at a time. Plain canvas with a
   little perspective: no library, so it also runs well on phones. */
(function () {
  'use strict';

  var canvases = document.querySelectorAll('canvas[data-system]');
  if (!canvases.length || !canvases[0].getContext) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- One made-up system: four layers, connected left to right ---------- */
  var seed = 11;                                   // the same picture on every visit
  var rand = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  var LAYERS = [4, 6, 6, 4];
  var nodes = [];
  var links = [];
  var layerStart = [];
  LAYERS.forEach(function (count, layer) {
    layerStart.push(nodes.length);
    for (var row = 0; row < count; row++) {
      var r = 3 + rand() * 1.6, a = rand() * Math.PI * 2, b = (rand() - 0.5) * 2;
      nodes.push({
        sorted: [(layer - 1.5) * 3, (row - (count - 1) / 2) * (6.4 / count), ((row % 3) - 1) * 1.5],
        tangled: [Math.cos(a) * r, b * 3.4, Math.sin(a) * r * 0.8]
      });
    }
  });
  var join = function (a, b, extra) {               // returns the link's index
    for (var i = 0; i < links.length; i++) if (links[i].a === a && links[i].b === b) return i;
    return links.push({ a: a, b: b, extra: Boolean(extra) }) - 1;
  };
  [0, 1, 2].forEach(function (l) {
    var from = LAYERS[l], to = LAYERS[l + 1];
    for (var i = 0; i < from; i++) {
      var near = Math.round(i * (to - 1) / (from - 1));
      join(layerStart[l] + i, layerStart[l + 1] + near);
      if (rand() > 0.45) join(layerStart[l] + i, layerStart[l + 1] + Math.min(to - 1, near + 1));
    }
    for (var j = 0; j < to; j++) join(layerStart[l] + Math.round(j * (from - 1) / (to - 1)), layerStart[l + 1] + j);
  });

  // The route that gets followed, its two weak points, and the way round them.
  var route = [layerStart[0] + 1, layerStart[1] + 2, layerStart[2] + 2, layerStart[3] + 1];
  var routeLinks = [join(route[0], route[1]), join(route[1], route[2]), join(route[2], route[3])];
  var gaps = [route[1], route[2]];
  var round = [route[0], layerStart[1] + 4, layerStart[2] + 4, route[3]];
  var fixLinks = [join(round[0], round[1], true), join(round[1], round[2], true), join(round[2], round[3], true)];

  /* What each step shows. n and l are one scene's target values for nodes and links. */
  var set = function (list, ids, values) {
    ids.forEach(function (i) { for (var key in values) list[i][key] = values[key]; });
  };
  var MODES = {
    all: function () {},
    follow: function (n, l) {
      set(l, routeLinks, { goldTo: 1, alphaTo: 1 });
      set(n, route, { litTo: 1 });
    },
    snag: function (n, l) {
      set(l, routeLinks, { goldTo: 1, alphaTo: 0.9 });
      set(l, [routeLinks[1]], { goldTo: 0, alphaTo: 0.35 });
      set(n, route, { litTo: 1 });
      set(n, gaps, { ringTo: 1 });
    },
    fix: function (n, l) {
      set(l, fixLinks, { goldTo: 1, alphaTo: 1 });
      set(n, round, { litTo: 1 });
      set(n, gaps, { ringTo: 0.45 });
    },
    work: function (n, l) {
      l.forEach(function (link) { link.alphaTo = 0.6; });
      set(l, routeLinks.concat(fixLinks), { goldTo: 1, alphaTo: 0.95 });
      n.forEach(function (node) { node.litTo = 1; });
    }
  };

  function Scene(canvas) {
    var ctx = canvas.getContext('2d');
    var kind = canvas.getAttribute('data-system');
    var w = 0, h = 0, colour = {};
    var sort = 1, sortTo = 1, mode = 'all';
    var rest = kind === 'hero' ? 0.46 : 0.3;       // turned a little, so the depth shows
    var yaw = rest, pitch = -0.16, aimX = 0, aimY = 0;
    var visible = false, frame = 0, last = 0, clock = 0;
    var pulses = [];
    var at = [];                                    // screen position of each node: x, y, depth
    for (var i = 0; i < (kind === 'hero' ? 14 : 9); i++) pulses.push({ link: null, t: rand(), speed: 0.35 + rand() * 0.4 });

    // Where each node and link is heading, and where it is now. The way round starts hidden.
    var n = nodes.map(function () { return { ring: 0, ringTo: 0, lit: 0.6, litTo: 0.6 }; });
    var l = links.map(function (link) { var a = link.extra ? 0 : 0.55; return { gold: 0, goldTo: 0, alpha: a, alphaTo: a }; });

    function setMode(next) {
      mode = next;
      n.forEach(function (s) { s.ringTo = 0; s.litTo = next === 'all' ? 0.95 : 0.4; });
      l.forEach(function (s, i) { s.goldTo = 0; s.alphaTo = links[i].extra ? 0 : (next === 'all' ? 0.55 : 0.2); });
      MODES[next](n, l);
      pulses.forEach(function (p) { p.link = null; });
      if (reduce.matches) settle();
    }

    function settle() {
      sort = sortTo;
      n.forEach(function (s) { s.ring = s.ringTo; s.lit = s.litTo; });
      l.forEach(function (s) { s.gold = s.goldTo; s.alpha = s.alphaTo; });
      draw();
    }

    function paint() {
      var css = getComputedStyle(canvas);
      ['--line-strong', '--text-2', '--gold', '--gold-text'].forEach(function (v) { colour[v] = css.getPropertyValue(v).trim(); });
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    var scale = 1;
    var cy = 1, sy = 0, cx = 1, sx = 0;

    // A point in the model to a point on screen, with a little perspective.
    function screen(x, y, z) {
      var x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      var y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      var k = 20 / (20 + z2);
      return [w / 2 + x1 * scale * k, h / 2 + y1 * scale * k, k];
    }

    function project() {
      var e = sort * sort * (3 - 2 * sort);          // ease in and out
      cy = Math.cos(yaw); sy = Math.sin(yaw); cx = Math.cos(pitch); sx = Math.sin(pitch);
      scale = Math.min(w / 11.8, h / 9);
      nodes.forEach(function (node, i) {
        at[i] = screen(
          node.tangled[0] + (node.sorted[0] - node.tangled[0]) * e,
          node.tangled[1] + (node.sorted[1] - node.tangled[1]) * e,
          node.tangled[2] + (node.sorted[2] - node.tangled[2]) * e);
      });
      return e;
    }

    // One see-through pane per layer. They appear as the system sorts itself out.
    function panes(e) {
      LAYERS.forEach(function (count, layer) {
        var x = (layer - 1.5) * 3;
        var c = [screen(x, -3.6, -2.2), screen(x, -3.6, 2.2), screen(x, 3.6, 2.2), screen(x, 3.6, -2.2)];
        ctx.beginPath();
        c.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
        ctx.closePath();
        ctx.fillStyle = colour['--line-strong'];
        ctx.globalAlpha = 0.09 * e;
        ctx.fill();
        ctx.strokeStyle = colour['--line-strong'];
        ctx.globalAlpha = 0.55 * e;
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }

    function line(a, b, colourName, alpha, width) {
      ctx.strokeStyle = colour[colourName];
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    function dot(p, r, colourName, alpha) {
      ctx.fillStyle = colour[colourName];
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw() {
      if (!w || !h) return;
      var e = project();
      ctx.clearRect(0, 0, w, h);
      var unit = Math.max(0.75, Math.min(1.3, w / 480));
      panes(e);

      links.forEach(function (link, i) {
        var s = l[i];
        if (s.alpha < 0.01) return;
        var a = at[link.a], b = at[link.b];
        line(a, b, '--line-strong', s.alpha * (1 - s.gold), 1.5 * unit);
        if (s.gold > 0.01) line(a, b, '--gold', s.alpha * s.gold, 2.4 * unit);
      });

      if (!reduce.matches) {
        pulses.forEach(function (p) {
          if (p.link === null) return;
          var a = at[links[p.link].a], b = at[links[p.link].b];
          dot([a[0] + (b[0] - a[0]) * p.t, a[1] + (b[1] - a[1]) * p.t], 3 * unit, '--gold-text', Math.min(1, l[p.link].alpha * 1.6));
        });
      }

      // Furthest first, so nearer nodes sit on top.
      nodes.map(function (node, i) { return i; }).sort(function (a, b) { return at[a][2] - at[b][2]; }).forEach(function (i) {
        var p = at[i], s = n[i], r = 5.6 * unit * p[2] * p[2];
        var lit = s.lit > 0.8 && mode !== 'all';
        var gold = lit || (mode === 'all' && route.indexOf(i) !== -1);
        dot(p, r * 2.5, gold ? '--gold-text' : '--text-2', 0.11 * s.lit);
        dot(p, r, gold ? '--gold-text' : '--text-2', Math.min(1, s.lit * p[2]));
        if (s.ring > 0.01) {
          var beat = reduce.matches ? 0 : Math.sin(clock * 3) * 1.5;
          ctx.strokeStyle = colour['--gold'];
          ctx.globalAlpha = s.ring;
          ctx.lineWidth = 2 * unit;
          ctx.setLineDash(s.ring > 0.7 ? [4, 4] : []);
          ctx.beginPath();
          ctx.arc(p[0], p[1], r + 8 * unit + beat, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });
      ctx.globalAlpha = 1;
    }

    // Pulses only travel along links that are showing; in a single step, only along the gold ones.
    function nextLink() {
      var pool = [];
      l.forEach(function (s, i) { if (mode === 'all' ? s.alphaTo > 0 : s.goldTo > 0) pool.push(i); });
      return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    }

    function tick(time) {
      var dt = last ? Math.min(0.05, (time - last) / 1000) : 0.016;
      last = time;
      clock += dt;
      var ease = Math.min(1, dt * 5);
      if (sort !== sortTo) sort = sortTo > sort ? Math.min(sortTo, sort + dt / 1.8) : Math.max(sortTo, sort - dt / 1.2);
      n.forEach(function (s) { s.ring += (s.ringTo - s.ring) * ease; s.lit += (s.litTo - s.lit) * ease; });
      l.forEach(function (s) { s.gold += (s.goldTo - s.gold) * ease; s.alpha += (s.alphaTo - s.alpha) * ease; });
      // A tangled system turns further: that is what makes it read as a tangle.
      yaw += ((rest + Math.sin(clock * 0.35) * (0.14 + (1 - sort) * 0.6) + aimX * 0.7) - yaw) * Math.min(1, dt * 3);
      pitch += ((aimY * 0.35 - 0.16) - pitch) * Math.min(1, dt * 3);
      pulses.forEach(function (p) {
        p.t += dt * p.speed * (0.35 + sort * 0.65);
        if (p.link === null || p.t > 1) { p.t = p.link === null ? p.t % 1 : 0; p.link = nextLink(); }
      });
      draw();
      frame = window.requestAnimationFrame(tick);
    }

    function run() {
      var animate = visible && !document.hidden && !reduce.matches;
      window.cancelAnimationFrame(frame);
      last = 0;
      if (animate) frame = window.requestAnimationFrame(tick);
      else settle();
    }

    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      aimX = (e.clientX - r.left) / r.width - 0.5;
      aimY = (e.clientY - r.top) / r.height - 0.5;
    });
    canvas.addEventListener('pointerleave', function () { aimX = aimY = 0; });
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; run(); }).observe(canvas);
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener('change', run);
    var themed = function () { paint(); draw(); };
    new MutationObserver(themed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themed);

    paint();
    setMode(kind === 'hero' ? 'all' : 'follow');
    if (kind === 'hero' && !reduce.matches) sort = 0;      // starts tangled, then sorts itself
    resize();

    return {
      setMode: setMode,
      tangle: function () {
        sortTo = sortTo === 1 ? 0 : 1;
        if (reduce.matches) settle();
        return sortTo === 0;
      }
    };
  }

  if (!window.ResizeObserver || !window.IntersectionObserver) return;
  canvases.forEach(function (canvas) { canvas.system = Scene(canvas); });
})();
