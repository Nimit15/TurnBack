import type { CorridorDefinition, HourlyTimelineSlot, Verdict } from '@turnback/contracts';
import * as THREE from 'three';
import {
  buildCorridorTerrain,
  elevationToWorldY,
  updateRoadRibbonColors,
  updateTerrainSnowcapColors,
  type CheckpointWorldPos,
  type ElevationBounds,
} from './buildCorridorTerrain';
import {
  WORLD_WIDTH,
  addAlpineLights,
  buildFreezingPlaneGroup,
  buildSnowParticles,
  createBeaconMeshes,
  createTurnBackHalo,
  updateTurnBackHalo,
  type BeaconRefs,
  type TurnBackHaloRefs,
} from './terrainAtmosphere';
import {
  DEFAULT_PHI,
  DEFAULT_RADIUS,
  DEFAULT_TARGET_Y,
  DEFAULT_THETA,
  type OrbitControllerState,
} from './terrainOrbit';

export interface SceneMutableState {
  bounds: ElevationBounds;
  terrainGeo: THREE.BufferGeometry;
  roadGeo: THREE.TubeGeometry;
  beacons: BeaconRefs[];
  halo: TurnBackHaloRefs;
  haloPos: CheckpointWorldPos | null;
  haloHardStop: boolean;
  targetFreezingY: number;
  lastSnowcapY: number;
  targetSnowOpacity: number;
  targetFogDensity: number;
  stormIntensity: number;
  orbit: OrbitControllerState;
  checkpointPositions: CheckpointWorldPos[];
}

export function resolveTurnBackTarget(
  positions: readonly CheckpointWorldPos[],
  safeAltId: string | null,
  verdict: Verdict,
): { pos: CheckpointWorldPos | null; isHardStop: boolean } {
  if (safeAltId) {
    const match = positions.find((p) => p.checkpointId === safeAltId) ?? null;
    if (match) return { pos: match, isHardStop: false };
  }
  if (verdict === 'DO_NOT_CROSS' && positions.length > 0) {
    return { pos: positions[positions.length - 1]!, isHardStop: true };
  }
  return { pos: null, isHardStop: false };
}

export function buildPassSceneObjects(params: {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  safeAlternativeCheckpointId: string | null;
  corridorVerdict: Verdict;
  maxSnowfallCm: number;
  initW: number;
  initH: number;
}) {
  const {
    corridor,
    activeSlot,
    safeAlternativeCheckpointId,
    corridorVerdict,
    maxSnowfallCm,
    initW,
    initH,
  } = params;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf4f2ec);
  const fog = new THREE.FogExp2(0xf4f2ec, 0.017);
  scene.fog = fog;
  addAlpineLights(scene);

  const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 100);
  const target = new THREE.Vector3(0, DEFAULT_TARGET_Y, 0);
  const orbit: OrbitControllerState = {
    theta: DEFAULT_THETA,
    phi: DEFAULT_PHI,
    radius: initW < 520 ? DEFAULT_RADIUS + 4.2 : DEFAULT_RADIUS + 0.8,
    dragging: false,
    userInteracted: false,
    goalTheta: null,
    goalPhi: null,
    goalRadius: null,
    goalTargetX: null,
    goalTargetY: null,
  };

  const built = buildCorridorTerrain(corridor);
  const initialFreezeY = elevationToWorldY(activeSlot.corridorFreezingLevelM, built.bounds);
  updateTerrainSnowcapColors(built.terrainGeometry, initialFreezeY);
  scene.add(
    new THREE.Mesh(
      built.terrainGeometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.02,
      }),
    ),
  );
  const wireMesh = new THREE.Mesh(
    built.wireframeGeometry,
    new THREE.MeshBasicMaterial({
      color: 0x3b3730,
      wireframe: true,
      transparent: true,
      opacity: 0.024,
    }),
  );
  wireMesh.position.y = 0.015;
  scene.add(wireMesh);

  // Subtle dark hairline casing beneath the matte-enamel highway ribbon for snow contrast.
  const casingMesh = new THREE.Mesh(
    built.roadCasingGeometry,
    new THREE.MeshBasicMaterial({ color: 0x111418, transparent: true, opacity: 0.45 }),
  );
  casingMesh.position.y = -0.02;
  scene.add(casingMesh);

  const roadMesh = new THREE.Mesh(
    built.roadGeometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      metalness: 0.05,
    }),
  );
  updateRoadRibbonColors(built.roadGeometry, corridor, activeSlot);
  scene.add(roadMesh);

  const freezingGroup = buildFreezingPlaneGroup();
  freezingGroup.position.y = initialFreezeY;
  scene.add(freezingGroup);

  const snowPoints = buildSnowParticles(360);
  scene.add(snowPoints);
  const beacons = createBeaconMeshes(scene, built.checkpointPositions);
  const halo = createTurnBackHalo(scene);
  const tb = resolveTurnBackTarget(
    built.checkpointPositions,
    safeAlternativeCheckpointId,
    corridorVerdict,
  );

  const mutableState: SceneMutableState = {
    bounds: built.bounds,
    terrainGeo: built.terrainGeometry,
    roadGeo: built.roadGeometry,
    beacons,
    halo,
    haloPos: tb.pos,
    haloHardStop: tb.isHardStop,
    targetFreezingY: initialFreezeY,
    lastSnowcapY: initialFreezeY,
    targetSnowOpacity: maxSnowfallCm > 0 ? Math.min(0.85, 0.28 + maxSnowfallCm * 0.3) : 0,
    targetFogDensity: 0.017,
    stormIntensity: maxSnowfallCm > 0 ? Math.min(1, maxSnowfallCm / 2.5) : 0,
    orbit,
    checkpointPositions: built.checkpointPositions,
  };

  return { scene, fog, camera, target, orbit, freezingGroup, snowPoints, mutableState };
}

export function stepTerrainFrame(params: {
  state: SceneMutableState;
  target: THREE.Vector3;
  camera: THREE.PerspectiveCamera;
  freezingGroup: THREE.Group;
  fog: THREE.FogExp2;
  snowPoints: THREE.Points;
  container: HTMLDivElement;
  labelEls: Record<string, HTMLButtonElement | null>;
  projVec: THREE.Vector3;
  elapsedSec: number;
}): void {
  const {
    state,
    target,
    camera,
    freezingGroup,
    fog,
    snowPoints,
    container,
    labelEls,
    projVec,
    elapsedSec,
  } = params;
  const { orbit } = state;

  if (!orbit.dragging && !orbit.userInteracted && orbit.goalTheta === null) orbit.theta += 0.00035;
  const easeField = (cur: number, goal: number | null, eps: number): [number, number | null] => {
    if (goal === null) return [cur, null];
    const next = cur + (goal - cur) * 0.09;
    return Math.abs(goal - next) < eps ? [goal, null] : [next, goal];
  };
  [orbit.theta, orbit.goalTheta] = easeField(orbit.theta, orbit.goalTheta, 0.003);
  [orbit.phi, orbit.goalPhi] = easeField(orbit.phi, orbit.goalPhi, 0.003);
  [orbit.radius, orbit.goalRadius] = easeField(orbit.radius, orbit.goalRadius, 0.02);
  [target.x, orbit.goalTargetX] = easeField(target.x, orbit.goalTargetX, 0.02);
  [target.y, orbit.goalTargetY] = easeField(target.y, orbit.goalTargetY, 0.02);

  freezingGroup.position.y += (state.targetFreezingY - freezingGroup.position.y) * 0.14;
  fog.density += (state.targetFogDensity - fog.density) * 0.08;
  updateTurnBackHalo(state.halo, state.haloPos, state.haloHardStop, elapsedSec);

  const snowMat = snowPoints.material as THREE.PointsMaterial;
  snowMat.opacity += (state.targetSnowOpacity - snowMat.opacity) * 0.08;
  if (snowMat.opacity > 0.02) {
    const snowPos = snowPoints.geometry.attributes['position'] as THREE.BufferAttribute;
    const fallSpeed = 0.024 + state.stormIntensity * 0.04;
    const driftX = state.stormIntensity * 0.014;
    for (let i = 0; i < snowPos.count; i++) {
      const sy = snowPos.getY(i) - fallSpeed;
      const sx = snowPos.getX(i) + driftX;
      snowPos.setY(i, sy < 0.1 ? 9.2 : sy);
      snowPos.setX(i, sx > WORLD_WIDTH / 2 + 2 ? -WORLD_WIDTH / 2 - 2 : sx);
    }
    snowPos.needsUpdate = true;
  }

  camera.position.set(
    target.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    target.y + orbit.radius * Math.cos(orbit.phi),
    target.z + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta),
  );
  camera.lookAt(target);

  const cw = container.clientWidth;
  const ch = container.clientHeight;
  for (const b of state.beacons) {
    const el = labelEls[b.checkpointId];
    if (!el) continue;
    projVec.copy(b.worldPos).project(camera);
    if (projVec.z <= -1 || projVec.z >= 1) {
      el.style.opacity = '0';
      continue;
    }
    const halfW = Math.max(58, el.offsetWidth / 2 + 12);
    const sx = Math.max(halfW, Math.min(cw - halfW, (projVec.x * 0.5 + 0.5) * cw));
    const sy = Math.max(28, Math.min(ch - 14, (-projVec.y * 0.5 + 0.5) * ch));
    el.style.opacity = '1';
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
  }
}
