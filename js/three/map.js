/* The Living Systems Map in 3D. One renderer serves every place the map appears:
   its canvas moves to whichever is on screen. Words and layout come from data/map.json.
   The camera matches scripts/living_map.py, so labels line up with the flat drawing. */
import { THREE, still } from './common.js';

const COLOUR = {
  slab: 0x6f8fd6, edge: 0x7c93c8, node: 0xdfe6fa, gold: 0xe9c176, snag: 0xff8f7a, side: 0x6c82bd,
};

export default function livingMap(data, maps) {
  const narrow = window.matchMedia('(max-width: 759px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2));
  const canvas = renderer.domElement;
  canvas.className = 'map-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(data.camera.fov, 1, 0.1, 100);
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(-4, 10, 7);
  const rim = new THREE.DirectionalLight(0xe9c176, 0.8);
  rim.position.set(8, 2, -6);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x142454, 1.5), sun, rim);
  const world = new THREE.Group();
  scene.add(world);

  /* A soft round spot, used for glows and contact shadows. */
  const spot = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const glow = (colour, scale) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(scale);
    return s;
  };

  let active = null;            // the .map element holding the canvas
  let built = '';               // which view is in the scene
  let view;
  let nodes = {};
  let routes = [];
  let dots = [];
  let ring;
  let mode = 'follow';
  let picked = '';
  let clock = 0;

  const at = (n) => new THREE.Vector3(n.x, data.layerY[n.layer], n.z);

  function curve(a, b) {
    const p0 = at(a).setY(data.layerY[a.layer] + data.height / 2);
    const p3 = at(b).setY(data.layerY[b.layer] + data.height / 2);
    const mid = a.layer !== b.layer ? (p0.y + p3.y) / 2 : p0.y + 1;
    return new THREE.CubicBezierCurve3(p0, new THREE.Vector3(p0.x, mid, p0.z), new THREE.Vector3(p3.x, mid, p3.z), p3);
  }

  function tube(points, radius, colour) {
    const path = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 40, radius, 8), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0 }));
    world.add(mesh);
    return mesh;
  }

  function clear() {
    world.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    world.clear();
  }

  function build(next) {
    clear();
    view = next;
    built = next.id;
    nodes = {};
    routes = [];
    dots = [];
    const [w, d] = data.slab;

    data.layerY.forEach((y) => {
      const geo = new THREE.BoxGeometry(w, 0.1, d);
      const slab = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: COLOUR.slab, transparent: true, opacity: 0.11, depthWrite: false, shininess: 80 }));
      slab.position.y = y - data.height / 2 - 0.05;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: COLOUR.edge, transparent: true, opacity: 0.55 }));
      slab.add(edge);
      world.add(slab);
    });

    view.nodes.forEach((info) => {
      const group = new THREE.Group();
      group.position.copy(at(info));
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(data.radius, data.radius, data.height, 36),
        new THREE.MeshStandardMaterial({ color: COLOUR.node, roughness: 0.35, metalness: 0.25, transparent: true }));
      const rimLine = new THREE.Mesh(new THREE.TorusGeometry(data.radius, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: COLOUR.gold, transparent: true }));
      rimLine.rotation.x = Math.PI / 2;
      rimLine.position.y = data.height / 2;
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: spot, color: 0x02061a, transparent: true, opacity: 0.6, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -data.height / 2 + 0.01;
      const halo = glow(COLOUR.gold, 2.2);
      halo.material.opacity = 0;
      group.add(shadow, body, rimLine, halo);
      world.add(group);
      nodes[info.id] = { info, group, body, rim: rimLine, halo, shadow, shown: info.fix ? 0 : 1, lit: 0 };
    });

    const byId = (id) => view.nodes.find((n) => n.id === id);
    const add = (kind, a, b) => {
      const c = curve(byId(a), byId(b));
      const colour = kind === 'side' ? COLOUR.side : COLOUR.gold;
      if (kind === 'broken') {
        routes.push({ kind, mesh: tube(c.getPoints(40).slice(0, 17), 0.045, COLOUR.snag) });
        routes.push({ kind, mesh: tube(c.getPoints(40).slice(24), 0.02, COLOUR.side) });
        return c;
      }
      routes.push({ kind, a, b, curve: c, mesh: tube(c.getPoints(40), kind === 'side' ? 0.02 : 0.045, colour) });
      return c;
    };
    const [from, to] = view.snag;
    view.path.slice(1).forEach((b, i) => { if (!(view.path[i] === from && b === to)) add('path', view.path[i], b); });
    view.side.forEach(([a, b]) => add('side', a, b));
    add('whole', from, to);
    const broken = add('broken', from, to);
    add('fix', from, view.via);
    add('fix', view.via, to);

    ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: COLOUR.snag, transparent: true, opacity: 0 }));
    ring.position.copy(broken.getPoint(0.5));
    const flare = glow(COLOUR.snag, 1.8);
    ring.add(flare);
    ring.userData.flare = flare;
    world.add(ring);

    const count = narrow ? 4 : 7;
    for (let i = 0; i < count; i++) {
      const dot = glow(0xffe2a6, 0.7);
      dot.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfff1d0 })));
      world.add(dot);
      dots.push({ sprite: dot, t: i / count });
    }
  }

  /* The curves a transaction follows in the current stage. */
  function journey() {
    const [from, to] = view.snag;
    const out = [];
    view.path.slice(1).forEach((b, i) => {
      const a = view.path[i];
      if (a === from && b === to) {
        if (mode === 'fix' || mode === 'work') out.push(...routes.filter((r) => r.kind === 'fix'));
        else out.push(routes.find((r) => r.kind === 'whole'));
      } else {
        out.push(routes.find((r) => r.kind === 'path' && r.a === a && r.b === b));
      }
    });
    return out;
  }

  const want = {
    path: () => 0.95,
    side: () => 0.45,
    whole: () => (mode === 'follow' ? 0.95 : 0),
    broken: () => (mode === 'snag' ? 1 : mode === 'fix' ? 0.35 : 0),
    fix: () => (mode === 'fix' || mode === 'work' ? 0.95 : 0),
  };

  /* `dt` 1 jumps straight to the stage; smaller values ease towards it. */
  function frame(dt) {
    clock += dt;
    const ease = still.matches ? 1 : Math.min(1, dt * 6);
    const fixed = mode === 'fix' || mode === 'work';
    routes.forEach((r) => {
      r.mesh.material.opacity += (want[r.kind]() - r.mesh.material.opacity) * ease;
      r.mesh.visible = r.mesh.material.opacity > 0.01;
    });

    const chain = journey();
    const [from] = view.snag;
    let limit = chain.length;
    if (mode === 'snag') limit = view.path.indexOf(from) + 0.4;       // stops at the gap
    const speed = mode === 'work' ? 0.13 : 0.085;
    dots.forEach((dot, i) => {
      dot.sprite.visible = true;
      if (!still.matches) dot.t = (dot.t + dt * speed * (mode === 'snag' ? 1.6 : 1)) % 1;
      let s = dot.t * chain.length;
      if (s > limit) s = limit - (i % 3) * 0.09;                      // they queue there
      const k = Math.min(chain.length - 1, Math.floor(s));
      dot.sprite.position.copy(chain[k].curve.getPoint(Math.min(1, s - k)));
      const waiting = mode === 'snag' && dot.t * chain.length > limit;
      dot.sprite.material.color.setHex(waiting ? COLOUR.snag : 0xffe2a6);
    });

    Object.values(nodes).forEach((n) => {
      const visible = !n.info.fix || fixed;
      n.shown += ((visible ? 1 : 0) - n.shown) * ease;
      n.group.visible = n.shown > 0.02;
      n.group.scale.setScalar(0.4 + 0.6 * n.shown);
      const onRoute = view.path.includes(n.info.id) || (fixed && n.info.id === view.via);
      const near = onRoute && dots.some((dot) => dot.sprite.position.distanceTo(n.group.position) < 0.75);
      const chosen = picked === n.info.id;
      n.lit += ((chosen ? 1 : near ? 0.7 : 0) - n.lit) * ease;
      n.body.material.color.setHex(chosen || (n.info.fix && fixed) ? COLOUR.gold : COLOUR.node);
      n.body.material.opacity = onRoute || chosen ? 1 : 0.55;
      n.rim.material.opacity = onRoute ? 1 : 0.2;
      n.halo.material.opacity = n.lit * 0.55;
    });

    const hurt = mode === 'snag' ? 1 : 0;
    ring.material.opacity += (hurt - ring.material.opacity) * ease;
    ring.userData.flare.material.opacity = ring.material.opacity * 0.8;
    ring.visible = ring.material.opacity > 0.02;
    ring.scale.setScalar(1 + (still.matches ? 0 : Math.sin(clock * 4) * 0.12));
    ring.quaternion.copy(camera.quaternion);
  }

  /* ---------- Camera: a fixed viewpoint that leans a little towards the pointer ---------- */
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  function look(dt) {
    const k = still.matches ? 0 : Math.min(1, dt * 3);
    lean.x += (lean.tx - lean.x) * k;
    lean.y += (lean.ty - lean.y) * k;
    const sway = still.matches ? 0 : Math.sin(clock * 0.3) * 1.6;
    const a = THREE.MathUtils.degToRad(data.camera.azimuth + lean.x * 9 + sway);
    const e = THREE.MathUtils.degToRad(data.camera.elevation + lean.y * 5);
    const r = data.camera.distance;
    camera.position.set(r * Math.cos(e) * Math.sin(a), r * Math.sin(e), r * Math.cos(e) * Math.cos(a));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }

  /* Keep the HTML labels on their nodes. */
  const point = new THREE.Vector3();
  function place() {
    const shown = active.querySelector(`.map-view[data-view="${built}"]`);
    const put = (el, x, y, z) => {
      point.set(x, y, z).project(camera);
      el.style.left = `${((point.x + 1) * 50).toFixed(2)}%`;
      el.style.top = `${((1 - point.y) * 50).toFixed(2)}%`;
    };
    shown.querySelectorAll('.map-node').forEach((b) => {
      const n = nodes[b.dataset.id].info;
      put(b, n.x, data.layerY[n.layer] + data.height / 2, n.z);
    });
    shown.querySelectorAll('.map-layer').forEach((s) => {
      put(s, data.slab[0] / 2 - 0.2, data.layerY[s.dataset.layer] - data.height / 2, data.slab[1] / 2 - 0.35);
    });
  }

  let last = 0;
  function tick(time) {
    const dt = Math.min(0.05, (time - (last || time)) / 1000);
    last = time;
    look(dt);
    frame(dt);
    place();
    renderer.render(scene, camera);
  }
  function once() {
    if (!active) return;
    look(1);
    frame(still.matches ? 1 : 0);
    place();
    renderer.render(scene, camera);
  }
  function run() {
    const animate = active && !document.hidden && !still.matches;
    last = 0;
    renderer.setAnimationLoop(animate ? tick : null);
    if (!animate) once();
  }

  function size() {
    if (!active) return;
    const stage = active.querySelector('.map-stage');
    renderer.setSize(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight), false);
    camera.aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
    camera.updateProjectionMatrix();
    once();
  }

  /* Read the stage, journey and chosen node from the element that has the canvas. */
  function update(el) {
    if (el !== active) return;
    const id = el.getAttribute('data-view');
    if (built !== id) build(data.views.find((v) => v.id === id));
    const next = el.getAttribute('data-mode');
    if (next !== mode && next === 'follow') dots.forEach((d, i) => { d.t = i / dots.length; });
    mode = next;
    const chosen = el.querySelector('.map-node[aria-pressed="true"]');
    picked = chosen ? chosen.dataset.id : '';
    once();
  }

  function move(el) {
    if (el === active) return;
    if (active) active.classList.remove('is-3d');
    active = el;
    if (el) {
      el.querySelector('.map-stage').prepend(canvas);
      el.classList.add('is-3d');
      update(el);
      size();
    }
    run();
  }

  const seen = new Map();
  const watcher = new IntersectionObserver((entries) => {
    entries.forEach((e) => { seen.set(e.target.parentElement, e.isIntersecting ? e.intersectionRect.height : 0); });
    let best = null;
    seen.forEach((height, el) => { if (height > (best ? seen.get(best) : 0)) best = el; });
    move(best);
  }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
  const resized = new ResizeObserver(size);
  maps.forEach((el) => {
    const stage = el.querySelector('.map-stage');
    watcher.observe(stage);
    resized.observe(stage);
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      lean.tx = (e.clientX - r.left) / r.width - 0.5;
      lean.ty = (e.clientY - r.top) / r.height - 0.5;
    });
    stage.addEventListener('pointerleave', () => { lean.tx = lean.ty = 0; });
  });
  canvas.addEventListener('webglcontextlost', () => { if (active) active.classList.remove('is-3d'); });
  document.addEventListener('visibilitychange', run);
  still.addEventListener('change', run);

  return { update };
}
