'use client';

import type { CorridorDefinition, HourlyTimelineSlot, Verdict } from '@turnback/contracts';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CameraPreset, Language } from '../../lib/types';
import { CheckpointOverlayLabels } from './CheckpointOverlayLabels';
import {
  VERDICT_HEX_NUM,
  elevationToWorldY,
  updateRoadRibbonColors,
  updateTerrainSnowcapColors,
} from './buildCorridorTerrain';
import { disposeSceneResources } from './terrainAtmosphere';
import { applyCameraPreset, attachTerrainInputAndResize } from './terrainOrbit';
import {
  buildPassSceneObjects,
  resolveTurnBackTarget,
  stepTerrainFrame,
  type SceneMutableState,
} from './terrainSceneLoop';

interface MountainPass3DProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  safeAlternativeCheckpointId: string | null;
  corridorVerdict: Verdict;
  maxSnowfallCm: number;
  minVisibilityM: number;
  cameraPreset: CameraPreset;
  presetSignal: number;
  resetSignal: number;
  lang: Language;
  onWebGLFailed: () => void;
}

export function MountainPass3D({
  corridor,
  activeSlot,
  selectedCheckpointId,
  onSelectCheckpoint,
  safeAlternativeCheckpointId,
  corridorVerdict,
  maxSnowfallCm,
  minVisibilityM,
  cameraPreset,
  presetSignal,
  resetSignal,
  lang,
  onWebGLFailed,
}: MountainPass3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const sceneRefs = useRef<SceneMutableState | null>(null);
  const onWebGLFailedRef = useRef(onWebGLFailed);
  onWebGLFailedRef.current = onWebGLFailed;

  const corridorKey = `${corridor.id}:${corridor.checkpoints.length}`;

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
    renderer.setClearColor(0xf4f2ec, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const built = buildPassSceneObjects({
      corridor,
      activeSlot,
      safeAlternativeCheckpointId,
      corridorVerdict,
      maxSnowfallCm,
      initW,
      initH,
    });
    sceneRefs.current = built.mutableState;

    const detachInput = attachTerrainInputAndResize(container, renderer, built.camera, built.orbit);
    const projVec = new THREE.Vector3();
    let rafId = 0;
    const startMs = performance.now();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const state = sceneRefs.current;
      if (!state) return;
      stepTerrainFrame({
        state,
        target: built.target,
        camera: built.camera,
        freezingGroup: built.freezingGroup,
        fog: built.fog,
        snowPoints: built.snowPoints,
        container,
        labelEls: labelElsRef.current,
        projVec,
        elapsedSec: (performance.now() - startMs) * 0.001,
      });
      renderer.render(built.scene, built.camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      detachInput();
      disposeSceneResources(built.scene, renderer);
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      sceneRefs.current = null;
    };
  }, [corridorKey]);

  useEffect(() => {
    const state = sceneRefs.current;
    if (!state) return;
    updateRoadRibbonColors(state.roadGeo, corridor, activeSlot);
    const freezeY = elevationToWorldY(activeSlot.corridorFreezingLevelM, state.bounds);
    state.targetFreezingY = freezeY;
    if (Math.abs(freezeY - state.lastSnowcapY) > 0.025) {
      updateTerrainSnowcapColors(state.terrainGeo, freezeY);
      state.lastSnowcapY = freezeY;
    }
    const visRatio = Math.max(0, Math.min(1, 1 - (minVisibilityM - 1000) / 8000));
    const snowRatio = Math.max(0, Math.min(1, maxSnowfallCm / 2.5));
    state.stormIntensity = Math.max(visRatio * 0.55, snowRatio);
    state.targetFogDensity = 0.016 + state.stormIntensity * 0.018;
    state.targetSnowOpacity = maxSnowfallCm > 0 ? Math.min(0.88, 0.28 + maxSnowfallCm * 0.3) : 0;

    const tb = resolveTurnBackTarget(
      state.checkpointPositions,
      safeAlternativeCheckpointId,
      corridorVerdict,
    );
    state.haloPos = tb.pos;
    state.haloHardStop = tb.isHardStop;

    for (const b of state.beacons) {
      const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === b.checkpointId);
      (b.head.material as THREE.MeshBasicMaterial).color.setHex(
        VERDICT_HEX_NUM[cpEval?.verdict ?? 'GO'],
      );
      const isSelected = b.checkpointId === selectedCheckpointId;
      (b.ring.material as THREE.MeshBasicMaterial).opacity = isSelected ? 0.9 : 0;
      (b.stem.material as THREE.MeshBasicMaterial).color.setHex(isSelected ? 0x0369a1 : 0x334155);
    }
  }, [
    corridor,
    activeSlot,
    selectedCheckpointId,
    safeAlternativeCheckpointId,
    corridorVerdict,
    maxSnowfallCm,
    minVisibilityM,
  ]);

  useEffect(() => {
    const state = sceneRefs.current;
    const container = containerRef.current;
    if (!state || !container || (presetSignal === 0 && resetSignal === 0)) return;
    applyCameraPreset(
      state.orbit,
      cameraPreset,
      container.clientWidth,
      state.targetFreezingY,
      state.checkpointPositions,
    );
  }, [cameraPreset, presetSignal, resetSignal]);

  const handleLabelClick = (cpId: string) => {
    onSelectCheckpoint(cpId);
    const pos = sceneRefs.current?.checkpointPositions.find((p) => p.checkpointId === cpId);
    if (pos && sceneRefs.current) sceneRefs.current.orbit.goalTargetX = pos.x * 0.32;
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#F4F2EC]">
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D topographic relief for ${corridor.name}`}
      />
      <CheckpointOverlayLabels
        corridor={corridor}
        activeSlot={activeSlot}
        selectedCheckpointId={selectedCheckpointId}
        lang={lang}
        labelElsRef={labelElsRef}
        onSelect={handleLabelClick}
      />
      <span className="pointer-events-none absolute right-3 bottom-2 hidden rounded border border-[#111418]/12 bg-[#FAF9F5]/90 px-2 py-0.5 font-mono text-[10px] text-[#474D54] sm:inline">
        {lang === 'hi' ? 'घुमाने के लिए ड्रैग करें' : 'Drag to orbit · Scroll to zoom'}
      </span>
    </div>
  );
}
