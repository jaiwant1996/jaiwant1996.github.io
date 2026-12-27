/* Behind the headline: a payments network, with money moving between systems. */
import { THREE, createStage, still, css } from './common.js';

export default function hero(section) {
  const host = document.createElement('div');
  host.className = 'hero-3d';
  host.setAttribute('aria-hidden', 'true');
  section.prepend(host);

  let seed = 7;                                     // same picture on every visit
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const group = new THREE.Group();
  const nodes = [];
  for (let i = 0; i < 46; i++) {
    nodes.push(new THREE.Vector3((rand() - 0.5) * 17, (rand() - 0.5) * 10, (rand() - 0.5) * 8));
  }

  // Join each point to its three nearest neighbours.
  const edges = [];
  const seen = new Set();
  nodes.forEach((a, i) => {
    nodes.map((b, j) => [a.distanceTo(b), j]).sort((p, q) => p[0] - q[0]).slice(1, 4).forEach(([, j]) => {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!seen.has(key)) { seen.add(key); edges.push([nodes[i], nodes[j]]); }
    });
  });

  const line = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.28 });
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edges.flat()), line));

  const dot = new THREE.MeshBasicMaterial();
  const hub = new THREE.MeshBasicMaterial();
  const small = new THREE.SphereGeometry(0.07, 10, 10);
  const big = new THREE.OctahedronGeometry(0.28);
  const ring = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.55));
  const ringLine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.7 });
  const hubs = [];
  nodes.forEach((p, i) => {
    const isHub = i % 9 === 0;
    const mesh = new THREE.Mesh(isHub ? big : small, isHub ? hub : dot);
    mesh.position.copy(p);
    group.add(mesh);
    if (isHub) {
      const cage = new THREE.LineSegments(ring, ringLine);
      cage.position.copy(p);
      group.add(cage);
      hubs.push(cage);
    }
  });

  const pulse = new THREE.MeshBasicMaterial();
  const pulseGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const pulses = Array.from({ length: 16 }, () => {
    const mesh = new THREE.Mesh(pulseGeo, pulse);
    group.add(mesh);
    return { mesh, edge: Math.floor(rand() * edges.length), t: rand(), speed: 0.25 + rand() * 0.45 };
  });

  const paint = () => {
    line.color.set(css(section, '--line-strong'));
    dot.color.set(css(section, '--text-2'));
    [hub, pulse].forEach((m) => m.color.set(css(section, '--gold-text')));
    ringLine.color.set(css(section, '--gold'));
  };

  let aimX = 0;
  let aimY = 0;
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || still.matches) return;
    const r = section.getBoundingClientRect();
    aimX = (e.clientX - r.left) / r.width - 0.5;
    aimY = (e.clientY - r.top) / r.height - 0.5;
  });

  const stage = createStage(host, {
    fov: 38,
    onTheme: paint,
    onFrame(dt, time) {
      group.rotation.y += ((Math.sin(time * 0.12) * 0.35 + aimX * 0.6) - group.rotation.y) * Math.min(1, dt * 2.5);
      group.rotation.x += ((aimY * 0.35) - group.rotation.x) * Math.min(1, dt * 2.5);
      hubs.forEach((h, i) => { h.rotation.y += dt * 0.5; h.rotation.x = time * 0.2 + i; });
      pulses.forEach((p) => {
        p.t += dt * p.speed;
        if (p.t > 1) { p.t = 0; p.edge = Math.floor(rand() * edges.length); }
        const [a, b] = edges[p.edge];
        p.mesh.position.lerpVectors(a, b, p.t);
      });
    },
  });
  stage.camera.position.set(0, 0, 15);
  stage.scene.add(group);
  paint();
  stage.draw();
  requestAnimationFrame(() => host.classList.add('on'));
}
