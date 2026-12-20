'use client';

import type { CorridorDefinition, HourlyTimelineSlot, Verdict } from '@turnback/contracts';
import { useEffect, useState } from 'react';
import type { CameraPreset, Language } from '../../lib/types';
import { ElevationMobileList } from '../ElevationMobileList';
import { ElevationSvgChart } from '../ElevationSvgChart';
import { MountainPass3D } from './MountainPass3D';
import { computeElevationBounds } from './buildCorridorTerrain';
import { detectWebGLSupport } from './terrainAtmosphere';

interface StageViewProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  safeAlternativeCheckpointId: string | null;
  corridorVerdict: Verdict;
  maxSnowfallCm: number;
  minVisibilityM: number;
  viewMode: '3d' | '2d';
  onForce2D: () => void;
  cameraPreset: CameraPreset;
  presetSignal: number;
  resetSignal: number;
  lang: Language;
}

export function StageView({
  corridor,
  activeSlot,
  selectedCheckpointId,
  onSelectCheckpoint,
  safeAlternativeCheckpointId,
  corridorVerdict,
  maxSnowfallCm,
  minVisibilityM,
  viewMode,
  onForce2D,
  cameraPreset,
  presetSignal,
  resetSignal,
  lang,
}: StageViewProps) {
  const [webglReady, setWebglReady] = useState<boolean | null>(null);

  useEffect(() => {
    const supported = detectWebGLSupport();
    setWebglReady(supported);
    if (!supported) onForce2D();
  }, [onForce2D]);

  const bounds = computeElevationBounds(corridor);

  if (viewMode === '2d' || webglReady === false) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F2EC] p-3 sm:px-6 sm:py-4">
        <div className="w-full max-w-4xl">
          <ElevationSvgChart
            corridor={corridor}
            activeSlot={activeSlot}
            selectedCheckpointId={selectedCheckpointId}
            onSelectCheckpoint={onSelectCheckpoint}
            minEl={bounds.minEl}
            elSpan={bounds.elSpan}
            lang={lang}
          />
          <ElevationMobileList
            corridor={corridor}
            activeSlot={activeSlot}
            selectedCheckpointId={selectedCheckpointId}
            onSelectCheckpoint={onSelectCheckpoint}
            minEl={bounds.minEl}
            elSpan={bounds.elSpan}
            lang={lang}
          />
        </div>
      </div>
    );
  }

  if (webglReady === null) {
    return <div className="h-full w-full animate-pulse bg-[#ECE9E0]" />;
  }

  return (
    <MountainPass3D
      corridor={corridor}
      activeSlot={activeSlot}
      selectedCheckpointId={selectedCheckpointId}
      onSelectCheckpoint={onSelectCheckpoint}
      safeAlternativeCheckpointId={safeAlternativeCheckpointId}
      corridorVerdict={corridorVerdict}
      maxSnowfallCm={maxSnowfallCm}
      minVisibilityM={minVisibilityM}
      cameraPreset={cameraPreset}
      presetSignal={presetSignal}
      resetSignal={resetSignal}
      lang={lang}
      onWebGLFailed={() => {
        setWebglReady(false);
        onForce2D();
      }}
    />
  );
}
