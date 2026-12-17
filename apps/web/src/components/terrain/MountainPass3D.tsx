'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Language } from '../../lib/types';
import { CheckpointOverlayLabels } from './CheckpointOverlayLabels';
import {
  VERDICT_HEX_NUM,
  buildCorridorTerrain,
  elevationToWorldY,
  updateRoadRibbonColors,
  type CheckpointWorldPos,
  type ElevationBounds,
} from './buildCorridorTerrain';
import {
  addAlpineLights,
  buildFreezingPlaneGroup,
  buildSnowParticles,
  createBeaconMeshes,
  disposeSceneResources,
  type BeaconRefs,
} from './terrainAtmosphere';
import { attachTerrainInputAndResize, type OrbitControllerState } from './terrainOrbit';

interface MountainPass3DProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  maxSnowfallCm: number;
  resetSignal: number;
  lang: Language;
  onWebGLFailed: () => void;
}

const DEFAULT_THETA = 0.56;
const DEFAULT_PHI = 1.07;
const DEFAULT_RADIUS = 19.8;

export function MountainPass3D({
  corridor,
  activeSlot,
  selectedCheckpointId,
  onSelectCheckpoint,
  maxSnowfallCm,
  resetSignal,
  lang,
  onWebGLFailed,
}: MountainPass3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const sceneRefs = useRef<{
    bounds: ElevationBounds;
    roadGeo: THREE.TubeGeometry;
    beacons: BeaconRefs[];
    targetFreezingY: number;
    targetSnowOpacity: number;
    orbit: OrbitControllerState;
    checkpointPositions: CheckpointWorldPos[];
    resetView: () => void;
  } | null>(null);

  const onWebGLFailedRef = useRef(onWebGLFailed);
  onWebGLFailedRef.current = onWebGLFailed;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLFailedRef.current();
      return;
    }

    const initW = Math.max(300, container.clientWidth);
    const initH = Math.max(240, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x090b0e, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090b0e, 0.032);
    addAlpineLights(scene);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 100);
    const target = new THREE.Vector3(0, 2.55, 0);
    const orbit: OrbitControllerState = {
      theta: DEFAULT_THETA,
      phi: DEFAULT_PHI,
      radius: initW < 520 ? DEFAULT_RADIUS + 4.0 : DEFAULT_RADIUS,
      dragging: false,
      userInteracted: false,
      goalTheta: null,
      goalTargetX: null,
    };

    const built = buildCorridorTerrain(corridor);
    scene.add(
      new THREE.Mesh(
        built.terrainGeometry,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.08 }),
      ),
    );
    const wireMesh = new THREE.Mesh(
      built.wireframeGeometry,
      new THREE.MeshBasicMaterial({
        color: 0x64748b,
        wireframe: true,
        transparent: true,
        opacity: 0.08,
      }),
    );
    wireMesh.position.y = 0.015;
    scene.add(wireMesh);

    const roadMesh = new THREE.Mesh(
      built.roadGeometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.35,
        metalness: 0.15,
        emissive: new THREE.Color(0x111827),
        emissiveIntensity: 0.4,
      }),
    );
    updateRoadRibbonColors(built.roadGeometry, corridor, activeSlot);
    scene.add(roadMesh);

    const freezingGroup = buildFreezingPlaneGroup();
    const initialFreezeY = elevationToWorldY(activeSlot.corridorFreezingLevelM, built.bounds);
    freezingGroup.position.y = initialFreezeY;
    scene.add(freezingGroup);

    const snowPoints = buildSnowParticles(420);
    scene.add(snowPoints);
    const beacons = createBeaconMeshes(scene, built.checkpointPositions);

    sceneRefs.current = {
      bounds: built.bounds,
      roadGeo: built.roadGeometry,
      beacons,
      targetFreezingY: initialFreezeY,
      targetSnowOpacity: maxSnowfallCm > 0 ? Math.min(0.85, 0.25 + maxSnowfallCm * 0.35) : 0,
      orbit,
      checkpointPositions: built.checkpointPositions,
      resetView: () => {
        orbit.goalTheta = DEFAULT_THETA;
        orbit.goalTargetX = 0;
        orbit.phi = DEFAULT_PHI;
        orbit.radius = container.clientWidth < 520 ? DEFAULT_RADIUS + 4.0 : DEFAULT_RADIUS;
      },
    };

    const detachInput = attachTerrainInputAndResize(container, renderer, camera, orbit);
    const projVec = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const state = sceneRefs.current;
      if (!state) return;

      if (!orbit.dragging && !orbit.userInteracted && orbit.goalTheta === null)
        orbit.theta += 0.00055;
      if (orbit.goalTheta !== null) {
        orbit.theta += (orbit.goalTheta - orbit.theta) * 0.08;
        if (Math.abs(orbit.goalTheta - orbit.theta) < 0.003) orbit.goalTheta = null;
      }
      if (orbit.goalTargetX !== null) {
        target.x += (orbit.goalTargetX - target.x) * 0.08;
        if (Math.abs(orbit.goalTargetX - target.x) < 0.02) orbit.goalTargetX = null;
      }

      freezingGroup.position.y += (state.targetFreezingY - freezingGroup.position.y) * 0.14;
      const snowMat = snowPoints.material as THREE.PointsMaterial;
      snowMat.opacity += (state.targetSnowOpacity - snowMat.opacity) * 0.08;
      if (snowMat.opacity > 0.02) {
        const snowPos = snowPoints.geometry.attributes['position'] as THREE.BufferAttribute;
        for (let i = 0; i < snowPos.count; i++) {
          const sy = snowPos.getY(i) - 0.028;
          snowPos.setY(i, sy < 0.1 ? 9.2 : sy);
        }
        snowPos.needsUpdate = true;
      }

      camera.position.set(
        target.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
        target.y + orbit.radius * Math.cos(orbit.phi),
        target.z + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta),
      );
      camera.lookAt(target);
      renderer.render(scene, camera);

      const cw = container.clientWidth;
      const ch = container.clientHeight;
      for (const b of state.beacons) {
        const el = labelElsRef.current[b.checkpointId];
        if (!el) continue;
        projVec.copy(b.worldPos).project(camera);
        if (projVec.z <= -1 || projVec.z >= 1) {
          el.style.opacity = '0';
          continue;
        }
        const halfW = Math.max(56, el.offsetWidth / 2 + 12);
        const sx = Math.max(halfW, Math.min(cw - halfW, (projVec.x * 0.5 + 0.5) * cw));
        const sy = Math.max(36, Math.min(ch - 16, (-projVec.y * 0.5 + 0.5) * ch));
        el.style.opacity = '1';
        el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      }
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      detachInput();
      disposeSceneResources(scene, renderer);
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      sceneRefs.current = null;
    };
  }, [corridor.id]);

  useEffect(() => {
    const state = sceneRefs.current;
    if (!state) return;
    updateRoadRibbonColors(state.roadGeo, corridor, activeSlot);
    state.targetFreezingY = elevationToWorldY(activeSlot.corridorFreezingLevelM, state.bounds);
    state.targetSnowOpacity = maxSnowfallCm > 0 ? Math.min(0.85, 0.25 + maxSnowfallCm * 0.35) : 0;

    for (const b of state.beacons) {
      const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === b.checkpointId);
      (b.head.material as THREE.MeshBasicMaterial).color.setHex(
        VERDICT_HEX_NUM[cpEval?.verdict ?? 'GO'],
      );
      const isSelected = b.checkpointId === selectedCheckpointId;
      (b.ring.material as THREE.MeshBasicMaterial).opacity = isSelected ? 0.9 : 0;
      (b.stem.material as THREE.MeshBasicMaterial).color.setHex(isSelected ? 0x38bdf8 : 0x94a3b8);
    }
  }, [corridor, activeSlot, selectedCheckpointId, maxSnowfallCm]);

  useEffect(() => {
    if (resetSignal > 0 && sceneRefs.current) sceneRefs.current.resetView();
  }, [resetSignal]);

  const handleLabelClick = (cpId: string) => {
    onSelectCheckpoint(cpId);
    const pos = sceneRefs.current?.checkpointPositions.find((p) => p.checkpointId === cpId);
    if (pos && sceneRefs.current) sceneRefs.current.orbit.goalTargetX = pos.x * 0.32;
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#090B0E]">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <CheckpointOverlayLabels
        corridor={corridor}
        activeSlot={activeSlot}
        selectedCheckpointId={selectedCheckpointId}
        lang={lang}
        labelElsRef={labelElsRef}
        onSelect={handleLabelClick}
      />
    </div>
  );
}
