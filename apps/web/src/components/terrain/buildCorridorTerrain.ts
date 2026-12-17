import type { CorridorDefinition, HourlyTimelineSlot, Verdict } from '@turnback/contracts';
import * as THREE from 'three';
import { MAX_WORLD_HEIGHT, WORLD_DEPTH, WORLD_WIDTH } from './terrainAtmosphere';

export const VERDICT_HEX_NUM: Record<Verdict, number> = {
  GO: 0x10b981,
  CAUTION: 0xf59e0b,
  '4X4_ONLY': 0xf97316,
  DO_NOT_CROSS: 0xef4444,
};

export interface ElevationBounds {
  minEl: number;
  maxEl: number;
  elSpan: number;
}

export interface CheckpointWorldPos {
  checkpointId: string;
  x: number;
  y: number;
  z: number;
}

export interface CorridorTerrainData {
  bounds: ElevationBounds;
  terrainGeometry: THREE.BufferGeometry;
  wireframeGeometry: THREE.BufferGeometry;
  roadGeometry: THREE.TubeGeometry;
  checkpointPositions: CheckpointWorldPos[];
}

export function computeElevationBounds(corridor: CorridorDefinition): ElevationBounds {
  const rawMin = Math.min(...corridor.checkpoints.map((c) => c.elevationM));
  const rawMax = Math.max(...corridor.checkpoints.map((c) => c.elevationM));
  const minEl = Math.max(0, Math.floor((rawMin - 250) / 250) * 250);
  const maxEl = Math.ceil((rawMax + 450) / 250) * 250;
  return { minEl, maxEl, elSpan: Math.max(500, maxEl - minEl) };
}

export function elevationToWorldY(elevM: number, bounds: ElevationBounds): number {
  const ratio = (elevM - bounds.minEl) / bounds.elSpan;
  return Math.max(0.05, Math.min(1.12, ratio)) * MAX_WORLD_HEIGHT;
}

function roadZAtNormX(xNorm: number): number {
  return Math.sin(xNorm * Math.PI * 1.5 - 0.45) * 1.35 + Math.cos(xNorm * Math.PI * 2.8) * 0.3;
}

function pseudoNoise(x: number, z: number): number {
  const n1 = Math.sin(x * 0.48 + z * 0.37) * Math.cos(z * 0.52 - x * 0.29);
  const n2 = Math.sin(x * 1.15 - z * 0.88) * 0.45;
  const n3 = Math.cos(x * 2.3 + z * 1.95) * 0.18;
  return n1 + n2 + n3;
}

function sampleSplineElevation(
  xNorm: number,
  checkpoints: CorridorDefinition['checkpoints'],
  maxDistKm: number,
): number {
  const dist = xNorm * maxDistKm;
  if (checkpoints.length === 0) return 2000;
  if (dist <= checkpoints[0]!.distanceFromStartKm) return checkpoints[0]!.elevationM;
  const last = checkpoints[checkpoints.length - 1]!;
  if (dist >= last.distanceFromStartKm) return last.elevationM;

  for (let i = 0; i < checkpoints.length - 1; i++) {
    const a = checkpoints[i]!;
    const b = checkpoints[i + 1]!;
    if (dist >= a.distanceFromStartKm && dist <= b.distanceFromStartKm) {
      const span = Math.max(0.001, b.distanceFromStartKm - a.distanceFromStartKm);
      const t = (dist - a.distanceFromStartKm) / span;
      const smoothT = t * t * (3 - 2 * t);
      return a.elevationM + (b.elevationM - a.elevationM) * smoothT;
    }
  }
  return last.elevationM;
}

export function buildCorridorTerrain(corridor: CorridorDefinition): CorridorTerrainData {
  const bounds = computeElevationBounds(corridor);
  const checkpoints = corridor.checkpoints;
  const maxDistKm = Math.max(1, checkpoints[checkpoints.length - 1]?.distanceFromStartKm ?? 1);

  const terrainGeometry = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_DEPTH, 64, 48);
  terrainGeometry.rotateX(-Math.PI / 2);

  const pos = terrainGeometry.attributes['position'] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const valleyColor = new THREE.Color(0x0f141b);
  const ridgeColor = new THREE.Color(0x1f2835);
  const crestColor = new THREE.Color(0x647b96);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const xNorm = (vx + WORLD_WIDTH / 2) / WORLD_WIDTH;
    const roadY = elevationToWorldY(sampleSplineElevation(xNorm, checkpoints, maxDistKm), bounds);
    const centerZ = roadZAtNormX(xNorm);
    const lateralDist = Math.abs(vz - centerZ);
    const valleyMask = THREE.MathUtils.smoothstep(lateralDist, 0.45, 5.4);
    const backSlopeBias = vz < centerZ ? 1.25 : 0.65;
    const ridgeGain =
      valleyMask *
      backSlopeBias *
      (1.45 + 1.1 * Math.abs(pseudoNoise(vx * 0.55, vz * 0.55)) + xNorm * 0.9);
    const detail = valleyMask * pseudoNoise(vx * 1.1, vz * 1.1) * 0.35;

    const finalY = Math.max(0.04, roadY - 0.1 + ridgeGain + detail);
    pos.setY(i, finalY);

    const hRatio = Math.max(0, Math.min(1, finalY / (MAX_WORLD_HEIGHT * 1.12)));
    if (hRatio < 0.62) {
      tmpColor.lerpColors(valleyColor, ridgeColor, hRatio / 0.62);
    } else {
      tmpColor.lerpColors(ridgeColor, crestColor, (hRatio - 0.62) / 0.38);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeometry.computeVertexNormals();

  const roadSamples: THREE.Vector3[] = [];
  for (let i = 0; i <= 32; i++) {
    const xNorm = i / 32;
    const elevM = sampleSplineElevation(xNorm, checkpoints, maxDistKm);
    roadSamples.push(
      new THREE.Vector3(
        xNorm * WORLD_WIDTH - WORLD_WIDTH / 2,
        elevationToWorldY(elevM, bounds) + 0.06,
        roadZAtNormX(xNorm),
      ),
    );
  }

  const roadGeometry = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(roadSamples),
    96,
    0.11,
    8,
    false,
  );
  const roadPos = roadGeometry.attributes['position'] as THREE.BufferAttribute;
  roadGeometry.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(roadPos.count * 3), 3),
  );

  const checkpointPositions: CheckpointWorldPos[] = checkpoints.map((cp) => {
    const xNorm = cp.distanceFromStartKm / maxDistKm;
    return {
      checkpointId: cp.id,
      x: xNorm * WORLD_WIDTH - WORLD_WIDTH / 2,
      y: elevationToWorldY(cp.elevationM, bounds) + 0.06,
      z: roadZAtNormX(xNorm),
    };
  });

  return {
    bounds,
    terrainGeometry,
    wireframeGeometry: terrainGeometry.clone(),
    roadGeometry,
    checkpointPositions,
  };
}

export function updateRoadRibbonColors(
  roadGeometry: THREE.TubeGeometry,
  corridor: CorridorDefinition,
  activeSlot: HourlyTimelineSlot,
): void {
  const pos = roadGeometry.attributes['position'] as THREE.BufferAttribute;
  const colorAttr = roadGeometry.attributes['color'] as THREE.BufferAttribute;
  const checkpoints = corridor.checkpoints;
  const maxDistKm = Math.max(1, checkpoints[checkpoints.length - 1]?.distanceFromStartKm ?? 1);

  const stops = checkpoints.map((cp) => {
    const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
    return {
      x: (cp.distanceFromStartKm / maxDistKm) * WORLD_WIDTH - WORLD_WIDTH / 2,
      color: new THREE.Color(VERDICT_HEX_NUM[cpEval?.verdict ?? 'GO']),
    };
  });

  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    if (stops.length === 0) {
      tmp.setHex(0x10b981);
    } else if (vx <= stops[0]!.x) {
      tmp.copy(stops[0]!.color);
    } else if (vx >= stops[stops.length - 1]!.x) {
      tmp.copy(stops[stops.length - 1]!.color);
    } else {
      for (let s = 0; s < stops.length - 1; s++) {
        const a = stops[s]!;
        const b = stops[s + 1]!;
        if (vx >= a.x && vx <= b.x) {
          tmp.lerpColors(a.color, b.color, (vx - a.x) / Math.max(0.001, b.x - a.x));
          break;
        }
      }
    }
    colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colorAttr.needsUpdate = true;
}
