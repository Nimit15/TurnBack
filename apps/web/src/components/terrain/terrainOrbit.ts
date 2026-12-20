import * as THREE from 'three';
import type { CameraPreset } from '../../lib/types';
import type { CheckpointWorldPos } from './buildCorridorTerrain';

export const DEFAULT_THETA = 0.24;
export const DEFAULT_PHI = 1.04;
export const DEFAULT_RADIUS = 19.8;
export const DEFAULT_TARGET_Y = 2.55;

export interface OrbitControllerState {
  theta: number;
  phi: number;
  radius: number;
  dragging: boolean;
  userInteracted: boolean;
  goalTheta: number | null;
  goalPhi: number | null;
  goalRadius: number | null;
  goalTargetX: number | null;
  goalTargetY: number | null;
}

export function applyCameraPreset(
  orbit: OrbitControllerState,
  preset: CameraPreset,
  containerWidth: number,
  freezingWorldY: number,
  checkpoints: readonly CheckpointWorldPos[],
): void {
  const mobilePad = containerWidth < 520 ? 3.8 : 0;
  if (preset === 'overview') {
    orbit.goalTheta = DEFAULT_THETA;
    orbit.goalPhi = DEFAULT_PHI;
    orbit.goalRadius = DEFAULT_RADIUS + mobilePad;
    orbit.goalTargetX = 0;
    orbit.goalTargetY = DEFAULT_TARGET_Y;
    return;
  }
  if (preset === 'freeze') {
    orbit.goalTheta = 0.14;
    orbit.goalPhi = 1.32;
    orbit.goalRadius = 17.4 + mobilePad;
    orbit.goalTargetX = 0;
    orbit.goalTargetY = Math.max(1.2, Math.min(5.2, freezingWorldY));
    return;
  }
  const summit = checkpoints.reduce<CheckpointWorldPos | null>(
    (best, cp) => (!best || cp.y > best.y ? cp : best),
    null,
  );
  orbit.goalTheta = -0.34;
  orbit.goalPhi = 0.92;
  orbit.goalRadius = 12.8 + mobilePad;
  orbit.goalTargetX = summit ? summit.x * 0.65 : 4.2;
  orbit.goalTargetY = summit ? Math.max(2.0, summit.y + 0.45) : 3.6;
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
    orbit.goalPhi = null;
    orbit.goalRadius = null;
    orbit.goalTargetX = null;
    orbit.goalTargetY = null;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!orbit.dragging) return;
    orbit.theta -= (e.clientX - lastX) * 0.0065;
    orbit.phi = Math.max(0.55, Math.min(1.36, orbit.phi - (e.clientY - lastY) * 0.0055));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerUp = () => {
    orbit.dragging = false;
  };
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    orbit.goalRadius = null;
    orbit.radius = Math.max(11.0, Math.min(25.0, orbit.radius + e.deltaY * 0.01));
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
