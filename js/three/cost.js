/* Monthly cost at every size, as 3D columns. The numbers come from js/cost.js. */
import { THREE, createStage, dragTurn, still, css } from './common.js';

export default function costChart(section) {
  const figure = section.querySelector('.scene-cost');
  if (!figure || !window.costState) return;
  figure.hidden = false;
  const host = figure.querySelector('.scene-host');
  const labels = figure.querySelector('.scene-labels');
  const summary = figure.querySelector('.sr-only');

  const world = new THREE.Group();
  const paintList = [];
  const mat = (Type, variable, opts) => {
    const m = new Type(opts);
    paintList.push([m, variable]);
    return m;
  };
  const paint = () => paintList.forEach(([m, variable]) => m.color.set(css(figure, variable)));
  const tag = (cls) => {
    const el = document.createElement('span');
    el.className = `scene-tag ${cls}`;
    labels.append(el);
    return el;
  };

  const usd = (n) => (n === null ? 'Custom' : `$${Math.round(n).toLocaleString('en-GB')}`);
  let height = 6;                                // tallest column, set to suit the box
  const GAP = 3.4;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  unit.translate(0, 0.5, 0);                     // grow upwards from the floor
  const providerMat = mat(THREE.MeshLambertMaterial, '--dg-edge');
  const ownMat = mat(THREE.MeshLambertMaterial, '--gold');

  const groups = window.costState.series.map((s, i) => {
    const x = (i - 1.5) * GAP;
    const floorMat = mat(THREE.MeshBasicMaterial, '--gold', { transparent: true, opacity: 0 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(GAP * 0.86, 0.08, 2.4), floorMat);
    floor.position.set(x, -0.05, 0);
    const bars = [providerMat, ownMat].map((m, k) => {
      const bar = new THREE.Mesh(unit, m);
      bar.scale.set(1.05, 0.05, 1.05);
      bar.position.set(x + (k ? 0.62 : -0.62), 0, 0);
      world.add(bar);
      return bar;
    });
    world.add(floor);
    const name = tag('scene-tag--axis');
    name.textContent = `${s.drivers.toLocaleString('en-GB')}`;
    return { x, floorMat, bars, values: [tag('scene-tag--value'), tag('scene-tag--value')], name, target: [0.05, 0.05], drivers: s.drivers };
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(GAP * 4 + 0.4, 0.1, 3), mat(THREE.MeshLambertMaterial, '--dg-box'));
  base.position.y = -0.14;
  world.add(base);

  function read(state) {
    const max = Math.max(...state.series.flatMap((s) => [s.provider || 0, s.own]));
    state.series.forEach((s, i) => {
      const g = groups[i];
      g.target = [s.provider, s.own].map((v) => Math.max(0.06, (v || 0) / max * height));
      g.values[0].textContent = usd(s.provider);
      g.values[1].textContent = usd(s.own);
      g.floorMat.opacity = s.drivers === state.drivers ? 0.45 : 0;
      g.name.classList.toggle('on', s.drivers === state.drivers);
    });
    summary.textContent = `Monthly cost at ${state.mins} minutes a day. ` + state.series.map((s) =>
      `${s.drivers.toLocaleString('en-GB')} drivers: provider ${usd(s.provider)}, own server ${usd(s.own)}.`).join(' ');
  }

  let turn = 0;
  const stage = createStage(host, {
    fov: 26,
    onTheme: paint,
    onResize() {
      const camera = stage.camera;
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max((GAP * 2 + 0.3) / (tan * camera.aspect), 4.6 / tan);
      height = Math.max(5, 2 * distance * tan * 0.68);
      camera.position.set(0, height / 2 + distance * 0.22, distance);
      camera.lookAt(0, height / 2 - 0.2, 0);
      if (window.costState) read(window.costState);
    },
    onFrame(dt) {
      const ease = still.matches || !dt ? 1 : Math.min(1, dt * 8);
      world.rotation.y += (turn - world.rotation.y) * ease;
      world.updateMatrixWorld();
      const p = new THREE.Vector3();
      const put = (el, x, y, z) => { p.set(x, y, z).applyMatrix4(world.matrixWorld); stage.place(el, p.x, p.y, p.z); };
      groups.forEach((g) => {
        g.bars.forEach((bar, k) => {
          bar.scale.y += (g.target[k] - bar.scale.y) * ease;
          put(g.values[k], bar.position.x, bar.scale.y + 0.45, 0);
        });
        put(g.name, g.x, -0.2, 1.9);
      });
    },
  });
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(5, 10, 9);
  stage.scene.add(new THREE.AmbientLight(0xffffff, 2), sun, world);
  paint();
  read(window.costState);
  stage.draw();

  document.addEventListener('cost:update', (e) => { read(e.detail); stage.draw(); });
  dragTurn(host, (dx) => {
    turn = Math.max(-0.55, Math.min(0.55, turn + dx * 0.006));
    if (still.matches) stage.draw();
  });
  // Clicking a column picks that size in the calculator above.
  let down = 0;
  host.addEventListener('pointerdown', (e) => { down = e.clientX; });
  host.addEventListener('click', (e) => {
    if (Math.abs(e.clientX - down) > 6) return;
    const r = host.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), stage.camera);
    const hit = ray.intersectObjects(world.children)[0];
    if (!hit) return;
    const g = groups.find((item) => item.bars.includes(hit.object) || hit.object.material === item.floorMat);
    const radio = g && section.querySelector(`input[name="drivers"][value="${g.drivers}"]`);
    if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}
