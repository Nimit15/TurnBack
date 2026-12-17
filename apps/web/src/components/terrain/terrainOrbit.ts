import * as THREE from 'three';

export interface OrbitControllerState {
  theta: number;
  phi: number;
  radius: number;
  dragging: boolean;
  userInteracted: boolean;
  goalTheta: number | null;
  goalTargetX: number | null;
}

export function attachTerrainInputAndResize(
  container: HTMLDivElement,
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  orbit: OrbitControllerState,
): () => void {
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (e: PointerEvent) => {
    orbit.dragging = true;
    orbit.userInteracted = true;
    orbit.goalTheta = null;
    orbit.goalTargetX = null;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!orbit.dragging) return;
    orbit.theta -= (e.clientX - lastX) * 0.0065;
    orbit.phi = Math.max(0.55, Math.min(1.28, orbit.phi - (e.clientY - lastY) * 0.0055));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerUp = () => {
    orbit.dragging = false;
  };
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    orbit.radius = Math.max(11.5, Math.min(24.5, orbit.radius + e.deltaY * 0.01));
  };

  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('wheel', onWheel, { passive: false });

  let resizeRaf = 0;
  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    const w = Math.max(300, Math.round(entry.contentRect.width));
    const h = Math.max(220, Math.round(entry.contentRect.height));
    if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
    resizeRaf = window.requestAnimationFrame(() => {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
  });
  resizeObserver.observe(container);

  return () => {
    if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
    resizeObserver.disconnect();
    dom.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    dom.removeEventListener('wheel', onWheel);
  };
}
