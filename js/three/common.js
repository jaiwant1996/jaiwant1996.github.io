/* Shared set-up for the 3D scenes: renderer, camera, sizing, pausing and theme changes. */
import * as THREE from '/assets/vendor/three/three.module.min.js';

export { THREE };

export const still = window.matchMedia('(prefers-reduced-motion: reduce)');

export function css(el, name) {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

/* A canvas that fills `host`. It only animates while on screen, and only redraws
   on demand for visitors who have asked for less motion. */
export function createStage(host, { fov = 30, onFrame, onResize, onTheme } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
  const size = { w: 1, h: 1 };
  let visible = false;
  let last = 0;

  const draw = (time = performance.now()) => {
    const dt = Math.min(0.05, (time - (last || time)) / 1000);
    last = time;
    if (onFrame) onFrame(dt, time / 1000);
    renderer.render(scene, camera);
  };
  const run = () => {
    const animate = visible && !document.hidden && !still.matches;
    last = 0;
    renderer.setAnimationLoop(animate ? draw : null);
    if (!animate) draw();
  };
  const resize = () => {
    size.w = Math.max(1, host.clientWidth);
    size.h = Math.max(1, host.clientHeight);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    if (onResize) onResize(size);
    draw();
  };

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; run(); }).observe(host);
  document.addEventListener('visibilitychange', run);
  still.addEventListener('change', run);

  const themed = () => { if (onTheme) onTheme(); draw(); };
  new MutationObserver(themed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themed);

  /* Screen position of a point in the scene, for HTML labels drawn over the canvas. */
  const v = new THREE.Vector3();
  const place = (el, x, y, z) => {
    camera.updateMatrixWorld();
    v.set(x, y, z).project(camera);
    el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2 * size.w).toFixed(1)}px, ${((1 - v.y) / 2 * size.h).toFixed(1)}px)`;
  };

  return { renderer, scene, camera, size, draw, place };
}

/* Sideways dragging turns a scene. Up and down still scrolls the page. */
export function dragTurn(host, turn) {
  let x = null;
  host.style.touchAction = 'pan-y';
  host.addEventListener('pointerdown', (e) => { x = e.clientX; });
  window.addEventListener('pointermove', (e) => {
    if (x === null) return;
    turn(e.clientX - x);
    x = e.clientX;
  });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => { x = null; }));
}
