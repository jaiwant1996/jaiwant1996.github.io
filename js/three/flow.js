/* The case-study diagrams in 3D. Words and layout come from data/work.json;
   the flat drawing stays in the page for screen readers and as the fallback. */
import { THREE, createStage, css } from './common.js';

export default function flow(figure) {
  const dataEl = figure.querySelector('script[type="application/json"]');
  const flat = figure.querySelector('.diagram');
  if (!dataEl || !flat) return;
  const data = JSON.parse(dataEl.textContent);

  const tools = document.createElement('div');
  tools.className = 'scene-tools';
  const view = document.createElement('div');
  view.className = `scene-3d scene-3d--${data.kind}`;
  const host = document.createElement('div');
  host.className = 'scene-host';
  const labels = document.createElement('div');
  labels.className = 'scene-labels';
  labels.setAttribute('aria-hidden', 'true');
  const marks = document.createElement('div');     // the "where it can go wrong" buttons
  marks.className = 'scene-marks';
  view.append(host, labels, marks);
  const folds = Array.from((figure.parentElement || figure).querySelectorAll('.explain details'));

  const names = data.kind === 'routes' ? data.rows.map((r) => r.label) : data.stages.map((s) => s.title);
  const button = (text, pressed) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = text;
    b.setAttribute('aria-pressed', String(pressed));
    return b;
  };
  const picks = [button('All', true), ...names.map((n) => button(n, false))];
  const flatBtn = button('Flat diagram', false);
  flatBtn.classList.add('chip--flat');
  tools.append(...picks, flatBtn);
  const key = document.createElement('p');
  key.className = 'scene-key';
  key.textContent = data.legend || '';
  figure.prepend(tools, view, key);
  flat.classList.add('is-behind');

  const paintList = [];                         // [material, css variable]
  const material = (Type, variable, opts) => {
    const m = new Type(opts);
    paintList.push([m, variable]);
    return m;
  };
  const paint = () => paintList.forEach(([m, variable]) => m.color.set(css(figure, variable)));

  const world = new THREE.Group();
  const boxes = [];                             // { mesh, parts, pick, x, z, el }
  const movers = [];                            // particles
  const tags = [];                              // { el, x, y, z, pick }
  const tag = (cls, html, x, y, z, pick, on) => {
    const el = document.createElement('span');
    el.className = `scene-tag ${cls}${on && on.inside ? ' scene-tag--in' : ''}`;
    el.innerHTML = html;
    labels.append(el);
    tags.push({ el, x, y, z, pick, ...on });
    return el;
  };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function box(x, z, w, d, marked, pick) {
    const geo = new THREE.BoxGeometry(w, 0.5, d);
    const fill = material(THREE.MeshLambertMaterial, marked ? '--dg-mark-solid' : '--dg-box', { transparent: true });
    const edge = material(THREE.LineBasicMaterial, marked ? '--gold' : '--dg-edge', { transparent: true });
    const mesh = new THREE.Mesh(geo, fill);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    mesh.position.set(x, 0, z);
    world.add(mesh);
    const record = { mesh, materials: [fill, edge], pick, x, z, w, d };
    boxes.push(record);
    return record;
  }

  function path(from, to, pick, back) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = material(THREE.LineBasicMaterial, '--line-strong', { transparent: true });
    world.add(new THREE.Line(geo, mat));
    boxes.push({ materials: [mat], pick });
    for (let i = 0; i < 3; i++) {
      const dotMat = material(THREE.MeshBasicMaterial, '--gold', { transparent: true });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), dotMat);
      world.add(mesh);
      const reverse = back && i === 2;
      movers.push({ mesh, from: reverse ? to : from, to: reverse ? from : to, t: i / 3, pick });
      boxes.push({ materials: [dotMat], pick });
    }
  }

  let chosen = 0;
  let bounds;                                    // half width and half depth to fit on screen
  const narrow = () => figure.clientWidth < 600;
  let builtNarrow = null;

  function build() {
    builtNarrow = narrow();
    view.classList.toggle('scene-3d--narrow', builtNarrow);   // the frame's shape follows the layout
    world.clear();
    labels.textContent = '';
    marks.textContent = '';
    boxes.length = movers.length = tags.length = paintList.length = 0;

    if (data.kind === 'routes') {
      const gap = builtNarrow ? 4.1 : 5.9;
      const w = builtNarrow ? 3.3 : 4.5;
      const lane = builtNarrow ? 4 : 3.4;
      const depth = builtNarrow ? 2.3 : 1.8;
      data.rows.forEach((row, r) => {
        const z = (r - (data.rows.length - 1) / 2) * lane;
        row.nodes.forEach((name, n) => {
          const x = (n - 1) * gap;
          const on = box(x, z, w, depth, n === row.mark, r + 1);
          tag('', esc(name), x, 0.3, z, r + 1, { inside: on });
          if (n === 0) tag('scene-tag--title', esc(row.label), x, 0.3, z, r + 1, { above: on });
        });
        if (row.snag) {
          const mark = document.createElement('button');
          mark.type = 'button';
          mark.className = 'scene-mark';
          mark.textContent = '!';
          mark.title = row.snag.title;
          mark.setAttribute('aria-label', `${row.label}: ${row.snag.title}`);
          mark.addEventListener('click', () => {
            select(r + 1);
            folds.forEach((d) => { d.open = Number(d.dataset.pick) === r + 1; });
            stage.draw();
          });
          marks.append(mark);
          tags.push({ el: mark, x: gap / 2, y: 0.3, z, pick: r + 1 });
        }
        [0, 1].forEach((n) => path(new THREE.Vector3((n - 1) * gap + w / 2, 0.1, z), new THREE.Vector3(n * gap - w / 2, 0.1, z), r + 1, row.both));
      });
      bounds = [gap + w / 2 + (builtNarrow ? 0.35 : 0.9), lane * data.rows.length / 2 + 0.6];
    } else {
      // Wide blocks, stepped a little on wide screens so the order reads at a glance.
      const n = data.stages.length;
      const w = builtNarrow ? 8.4 : 9.5;
      const d = builtNarrow ? 3 : 2.7;
      const stepX = builtNarrow ? 0 : 1.8;
      const stepZ = d + 0.7;
      const at = (i) => [(i - (n - 1) / 2) * stepX, (i - (n - 1) / 2) * stepZ];
      data.stages.forEach((info, i) => {
        const [x, z] = at(i);
        const on = box(x, z, w, d, Boolean(info.mine), i + 1);
        tag('scene-tag--stage', `<b>${esc(info.title)}</b><small>${esc(info.sub)}</small>` +
          (info.mine ? `<em>${esc(info.mine)}</em>` : ''), x, 0.3, z, i + 1, { inside: on });
        if (i < n - 1) {
          const [nx, nz] = at(i + 1);
          path(new THREE.Vector3(x, 0.1, z + d / 2), new THREE.Vector3(nx, 0.1, nz - d / 2), i + 1, false);
        }
      });
      bounds = [((n - 1) * stepX + w) / 2 + (builtNarrow ? 0.4 : 1.1), ((n - 1) * stepZ + d) / 2];
    }
    paint();
    select(chosen);
  }

  function select(index) {
    chosen = index;
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    const dim = (pick) => index !== 0 && pick !== index;
    boxes.forEach((b) => {
      b.materials.forEach((m) => { m.opacity = dim(b.pick) ? 0.18 : 1; });
      if (b.mesh) b.mesh.position.y = index !== 0 && b.pick === index ? 0.45 : 0;
    });
    tags.forEach((t) => t.el.classList.toggle('dim', dim(t.pick)));
  }

  // The flat area on top of a block, as it appears on screen.
  function topOf(b) {
    const camera = stage.camera;
    camera.updateMatrixWorld();
    world.updateMatrixWorld();
    const lift = b.mesh.position.y + 0.25;
    const [tl, tr, bl, br] = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const v = new THREE.Vector3(b.x + sx * b.w / 2, lift, b.z + sz * b.d / 2).applyMatrix4(world.matrixWorld).project(camera);
      return { x: (v.x + 1) / 2 * stage.size.w, y: (1 - v.y) / 2 * stage.size.h };
    });
    const left = Math.max(tl.x, bl.x);
    const top = Math.max(tl.y, tr.y);
    return { left, top, width: Math.min(tr.x, br.x) - left, height: Math.min(bl.y, br.y) - top };
  }

  // Size the labels to their blocks: wrap to the width, then shrink until every
  // one fits. All labels in a diagram share one size.
  function fit() {
    if (stage.size.w < 10) return;                 // not laid out yet, or the flat view is showing
    const inside = tags.filter((t) => t.inside);
    const rooms = inside.map((t) => {
      const room = topOf(t.inside);
      t.el.style.width = `${Math.floor(room.width - 14)}px`;
      t.el.style.fontSize = '';
      t.el.dataset.box = [room.left, room.top, room.width, room.height].map(Math.round).join(',');
      return room;
    });
    if (!inside.length) return;
    const fits = () => inside.every((t, i) => t.el.scrollHeight <= rooms[i].height - 6 && t.el.scrollWidth <= t.el.clientWidth);
    let size = parseFloat(getComputedStyle(inside[0].el).fontSize);
    while (size > 10 && !fits()) {
      size -= 0.5;
      inside.forEach((t) => { t.el.style.fontSize = `${size}px`; });
    }
  }

  // Keep the whole diagram in view, looking down at an angle.
  function frame(camera) {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tilt = builtNarrow ? 0.4 : 0.66;        // radians from straight above
    // Depth looks shorter when seen at an angle, so allow for that.
    const distance = Math.max(bounds[0] / (tan * camera.aspect), (bounds[1] * Math.cos(tilt) + 0.9) / tan) * (builtNarrow ? 1.12 : 1.04);
    camera.position.set(0, Math.cos(tilt) * distance, Math.sin(tilt) * distance);
    camera.lookAt(0, 0, 0);
  }

  const stage = createStage(host, {
    fov: 26,
    onTheme: paint,
    onResize() {
      if (builtNarrow !== narrow()) build();
      frame(stage.camera);
      fit();
    },
    onFrame(dt) {
      movers.forEach((m) => {
        m.t = (m.t + dt * 0.32) % 1;
        m.mesh.position.lerpVectors(m.from, m.to, m.t);
      });
      world.updateMatrixWorld();
      const p = new THREE.Vector3();
      tags.forEach((t) => {
        if (t.above) {                              // a route's name, just above its first block
          const room = topOf(t.above);
          t.el.style.transform = `translate(${Math.round(room.left)}px, ${Math.round(room.top - t.el.offsetHeight - 3)}px)`;
          return;
        }
        if (t.inside) {                             // centred on top of its block
          const room = topOf(t.inside);
          t.el.style.transform = `translate(-50%, -50%) translate(${(room.left + room.width / 2).toFixed(1)}px, ${(room.top + room.height / 2).toFixed(1)}px)`;
          return;
        }
        p.set(t.x, t.y + (chosen !== 0 && t.pick === chosen ? 0.45 : 0), t.z).applyMatrix4(world.matrixWorld);
        stage.place(t.el, p.x, p.y, p.z);
      });
    },
  });
  const sun = new THREE.DirectionalLight(0xffffff, 0.7);
  sun.position.set(4, 12, 6);
  stage.scene.add(new THREE.AmbientLight(0xffffff, 2.4), sun, world);
  build();
  frame(stage.camera);
  fit();
  stage.draw();
  // Text is measured again once the web fonts are in.
  if (document.fonts) document.fonts.ready.then(() => { fit(); stage.draw(); });

  picks.forEach((b, i) => b.addEventListener('click', () => { select(i); stage.draw(); }));
  folds.forEach((d) => d.addEventListener('toggle', () => { if (d.open) { select(Number(d.dataset.pick)); stage.draw(); } }));
  flatBtn.addEventListener('click', () => {
    const showFlat = flatBtn.getAttribute('aria-pressed') !== 'true';
    flatBtn.setAttribute('aria-pressed', String(showFlat));
    view.hidden = showFlat;
    key.hidden = showFlat;
    picks.forEach((b) => { b.hidden = showFlat; });
    flat.classList.toggle('is-behind', !showFlat);
  });
}
