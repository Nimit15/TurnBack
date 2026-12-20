import * as THREE from 'three';
import type { CheckpointWorldPos } from './buildCorridorTerrain';

export const WORLD_WIDTH = 22;
export const WORLD_DEPTH = 14;
export const MAX_WORLD_HEIGHT = 6.2;

export interface BeaconRefs {
  checkpointId: string;
  worldPos: THREE.Vector3;
  stem: THREE.Mesh;
  head: THREE.Mesh;
  ring: THREE.Mesh;
}

export interface TurnBackHaloRefs {
  group: THREE.Group;
  innerRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  pillar: THREE.Mesh;
}

export function buildFreezingPlaneGroup(): THREE.Group {
  const group = new THREE.Group();
  const planeGeo = new THREE.PlaneGeometry(WORLD_WIDTH + 1.2, WORLD_DEPTH + 1.2);
  planeGeo.rotateX(-Math.PI / 2);
  const planeMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(planeGeo, planeMat));

  const hw = (WORLD_WIDTH + 1.2) / 2;
  const hd = (WORLD_DEPTH + 1.2) / 2;
  const borderPoints = [
    new THREE.Vector3(-hw, 0, -hd),
    new THREE.Vector3(hw, 0, -hd),
    new THREE.Vector3(hw, 0, hd),
    new THREE.Vector3(-hw, 0, hd),
  ];
  const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
  const borderMat = new THREE.LineBasicMaterial({
    color: 0x0369a1,
    transparent: true,
    opacity: 0.72,
  });
  group.add(new THREE.LineLoop(borderGeo, borderMat));

  const crossLineMat = new THREE.LineBasicMaterial({
    color: 0x0369a1,
    transparent: true,
    opacity: 0.18,
  });
  for (const zFrac of [-0.33, 0, 0.33]) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-hw, 0, hd * zFrac),
      new THREE.Vector3(hw, 0, hd * zFrac),
    ]);
    group.add(new THREE.Line(lineGeo, crossLineMat));
  }

  return group;
}

export function buildSnowParticles(count = 360): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 19341.123;
    const s3 = Math.sin(i * 45.164) * 28411.771;
    positions[i * 3] = (s1 - Math.floor(s1) - 0.5) * (WORLD_WIDTH + 3);
    positions[i * 3 + 1] = (s2 - Math.floor(s2)) * 9.5;
    positions[i * 3 + 2] = (s3 - Math.floor(s3) - 0.5) * (WORLD_DEPTH + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.12,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

export function createBeaconMeshes(
  scene: THREE.Scene,
  positions: readonly CheckpointWorldPos[],
): BeaconRefs[] {
  return positions.map((cp, idx) => {
    const stemH = idx % 2 === 0 ? 0.95 : 1.75;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, stemH, 8),
      new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.85 }),
    );
    stem.position.set(cp.x, cp.y + stemH / 2, cp.z);
    scene.add(stem);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0x15803d }),
    );
    head.position.set(cp.x, cp.y + stemH + 0.04, cp.z);
    scene.add(head);

    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0369a1,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    ring.position.set(cp.x, cp.y + 0.06, cp.z);
    scene.add(ring);

    return {
      checkpointId: cp.checkpointId,
      worldPos: new THREE.Vector3(cp.x, cp.y + stemH + 0.28, cp.z),
      stem,
      head,
      ring,
    };
  });
}

export function createTurnBackHalo(scene: THREE.Scene): TurnBackHaloRefs {
  const group = new THREE.Group();

  const innerGeo = new THREE.RingGeometry(0.32, 0.46, 36);
  innerGeo.rotateX(-Math.PI / 2);
  const innerRing = new THREE.Mesh(
    innerGeo,
    new THREE.MeshBasicMaterial({
      color: 0xc2410c,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(innerRing);

  const outerGeo = new THREE.RingGeometry(0.54, 0.66, 36);
  outerGeo.rotateX(-Math.PI / 2);
  const outerRing = new THREE.Mesh(
    outerGeo,
    new THREE.MeshBasicMaterial({
      color: 0x0369a1,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(outerRing);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.14, 1.3, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xc2410c,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  pillar.position.y = 0.65;
  group.add(pillar);

  group.visible = false;
  scene.add(group);
  return { group, innerRing, outerRing, pillar };
}

export function updateTurnBackHalo(
  halo: TurnBackHaloRefs,
  targetPos: CheckpointWorldPos | null,
  isHardStop: boolean,
  elapsedSec: number,
): void {
  if (!targetPos) {
    halo.group.visible = false;
    return;
  }
  halo.group.visible = true;
  halo.group.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);

  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.0);
  const innerHex = isHardStop ? 0xb91c1c : 0xb45309;
  const outerHex = isHardStop ? 0xc2410c : 0x0369a1;
  (halo.innerRing.material as THREE.MeshBasicMaterial).color.setHex(innerHex);
  (halo.outerRing.material as THREE.MeshBasicMaterial).color.setHex(outerHex);
  (halo.pillar.material as THREE.MeshBasicMaterial).color.setHex(innerHex);

  const outerScale = 0.94 + pulse * 0.28;
  halo.outerRing.scale.set(outerScale, 1, outerScale);
  (halo.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.3 + (1 - pulse) * 0.4;
  (halo.innerRing.material as THREE.MeshBasicMaterial).opacity = 0.68 + pulse * 0.28;
}

export function addAlpineLights(scene: THREE.Scene): void {
  // Bright architectural daylight lighting so ridges cast crisp sculptural relief shading.
  scene.add(new THREE.HemisphereLight(0xfdfbf6, 0x9c9484, 0.95));
  const keyLight = new THREE.DirectionalLight(0xfff8ea, 1.55);
  keyLight.position.set(12, 20, 14);
  scene.add(keyLight);
  const coolFill = new THREE.DirectionalLight(0xbfd9f2, 0.5);
  coolFill.position.set(-14, 11, -9);
  scene.add(coolFill);
}

export function disposeSceneResources(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
  renderer.dispose();
}

export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
