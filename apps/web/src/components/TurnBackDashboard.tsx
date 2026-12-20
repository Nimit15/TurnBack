'use client';

import { AlertCircle, History, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { UI_COPY } from '../lib/i18n';
import { downloadPocketCard } from '../lib/pocketCard';
import type { CameraPreset } from '../lib/types';
import { useTurnBackController } from '../lib/useTurnBackController';
import { TelemetryRail } from './TelemetryRail';
import { TimeScrubberDock } from './TimeScrubberDock';
import { TopNavBar } from './TopNavBar';
import { TripControlsBar } from './TripControlsBar';
import { VerdictStrip } from './VerdictStrip';
import { StageView } from './terrain/StageView';

export function TurnBackDashboard() {
  const c = useTurnBackController();
  const copy = UI_COPY[c.lang];
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [presetSignal, setPresetSignal] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const timeline = c.evaluation?.hourlyTimeline ?? [];
  const clampedHourIdx = Math.max(0, Math.min(timeline.length - 1, c.selectedHourIdx));
  const activeSlot = timeline[clampedHourIdx] ?? timeline[0] ?? null;

  const { maxSnowfallCm, minVisibilityM } = useMemo(() => {
    const map = c.evaluation?.telemetryByCheckpoint;
    if (!map || !activeSlot) return { maxSnowfallCm: 0, minVisibilityM: 10000 };
    let peakSnow = 0;
    let lowestVis = 10000;
    for (const cp of c.activeCorridor.checkpoints) {
      const pt = map[cp.id]?.find((t) => t.timeIst === activeSlot.timeIst);
      if (pt) {
        if (pt.snowfallCm > peakSnow) peakSnow = pt.snowfallCm;
        if (pt.visibilityM < lowestVis) lowestVis = pt.visibilityM;
      }
    }
    return { maxSnowfallCm: peakSnow, minVisibilityM: lowestVis };
  }, [c.evaluation, c.activeCorridor, activeSlot]);

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetSignal((n) => n + 1);
  };
  const handleResetView = () => {
    setCameraPreset('overview');
    setResetSignal((n) => n + 1);
  };
  const handleScrubHour = (idx: number) => {
    c.setIsPlaying(false);
    c.setSelectedHourIdx(idx);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F2EC] text-[#111418] lg:h-screen lg:overflow-hidden">
      <TopNavBar
        corridors={c.corridors}
        corridorSummaries={c.corridorSummaries}
        selectedCorridorId={c.selectedCorridorId}
        customRoute={c.customRoute}
        demoMode={c.demoMode}
        lang={c.lang}
        isOffline={c.isOffline}
        isPlanning={c.loading}
        canDownloadCard={Boolean(c.evaluation)}
        onSelectCorridor={c.handleSelectCorridor}
        onSelectMode={c.handleSelectMode}
        onToggleLang={c.setLang}
        onPlanCustomRoute={c.handlePlanCustomRoute}
        onDownloadCard={() => {
          if (c.evaluation) downloadPocketCard(c.activeCorridor, c.evaluation, c.lang);
        }}
      />

      {c.demoMode === 'dec6_replay' ? (
        <div className="border-b border-[#B45309]/30 bg-[#FCF3E6] px-4 py-1.5 text-center text-[11.5px] font-medium text-[#7C3A05]">
          <History className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
          Historical Case Study · Dec 6, 2026 Atal Tunnel Black-Ice Event (not live weather)
        </div>
      ) : c.demoMode === 'barrier_demo' ? (
        <div className="border-b border-[#B45309]/30 bg-[#FCF3E6] px-4 py-1.5 text-center text-[11.5px] font-medium text-[#7C3A05]">
          Sample Police Barrier Loaded · Local checkpoint restrictions supersede forecasts
        </div>
      ) : null}

      {c.errorMsg && !c.evaluation ? (
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center p-6">
          <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-md border border-[#B91C1C]/35 bg-[#FDECEC] p-4 text-sm text-[#7F1D1D]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-[#B91C1C]" aria-hidden="true" />
              <span>{c.errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void c.loadEvaluation()}
              className="inline-flex items-center gap-1.5 rounded border border-[#B91C1C]/40 bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        </main>
      ) : null}

      {c.loading && !c.evaluation ? (
        <main className="grid flex-1 grid-cols-1 lg:grid-cols-12">
          <div className="h-[360px] animate-pulse bg-[#ECE9E0] lg:col-span-8 lg:h-full" />
          <div className="h-[360px] animate-pulse border-t border-[#111418]/12 bg-[#FAF9F5] lg:col-span-4 lg:h-full lg:border-t-0 lg:border-l" />
        </main>
      ) : null}

      {c.evaluation && activeSlot ? (
        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
          <div className="flex flex-col lg:h-full lg:min-h-0 lg:w-[66%] lg:flex-1">
            <VerdictStrip
              corridor={c.activeCorridor}
              evaluation={c.evaluation}
              customRoute={c.customRoute}
              lang={c.lang}
            />

            <TripControlsBar
              vehicle={c.vehicle}
              onChangeVehicle={c.setVehicle}
              snowChains={c.snowChains}
              onToggleChains={c.setSnowChains}
              departHour={c.departHour}
              onChangeDepartHour={c.setDepartHour}
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              cameraPreset={cameraPreset}
              onSelectCameraPreset={handleSelectCameraPreset}
              onResetView={handleResetView}
              lang={c.lang}
            />

            <div className="relative h-[280px] w-full overflow-hidden bg-[#F4F2EC] lg:h-auto lg:min-h-[240px] lg:flex-1">
              <StageView
                corridor={c.activeCorridor}
                activeSlot={activeSlot}
                selectedCheckpointId={c.selectedCheckpointId}
                onSelectCheckpoint={c.setSelectedCheckpointId}
                safeAlternativeCheckpointId={c.evaluation.safeAlternative?.checkpointId ?? null}
                corridorVerdict={c.evaluation.verdict}
                maxSnowfallCm={maxSnowfallCm}
                minVisibilityM={minVisibilityM}
                viewMode={viewMode}
                onForce2D={() => setViewMode('2d')}
                cameraPreset={cameraPreset}
                presetSignal={presetSignal}
                resetSignal={resetSignal}
                lang={c.lang}
              />
            </div>

            <TimeScrubberDock
              corridor={c.activeCorridor}
              timeline={c.evaluation.hourlyTimeline}
              selectedHourIdx={clampedHourIdx}
              onChangeHourIdx={handleScrubHour}
              selectedCheckpointId={c.selectedCheckpointId}
              onSelectCheckpoint={c.setSelectedCheckpointId}
              turnBackTimeIst={c.evaluation.turnBackTimeIst}
              isPlaying={c.isPlaying}
              onTogglePlay={() => c.setIsPlaying((p) => !p)}
              lang={c.lang}
            />
          </div>

          <div className="lg:h-full lg:min-h-0 lg:w-[34%] lg:max-w-[490px] lg:shrink-0">
            <TelemetryRail
              corridor={c.activeCorridor}
              customRoute={c.customRoute}
              evaluation={c.evaluation}
              activeSlot={activeSlot}
              selectedCheckpointId={c.selectedCheckpointId}
              vehicle={c.vehicle}
              snowChains={c.snowChains}
              mode={c.demoMode}
              lang={c.lang}
              telemetry={c.telemetry}
              lastIdempotencyKey={c.lastIdempotencyKey}
              lastSubmitFeedback={c.lastSubmitFeedback}
              isSubmittingReport={c.isSubmittingReport}
              onLoadBarrierDemo={() =>
                c.handleSelectMode(c.demoMode === 'barrier_demo' ? 'live' : 'barrier_demo')
              }
              onSubmitReport={c.handleSubmitReport}
              onAdvisorTelemetry={(endpoint, latencyMs, audit) =>
                c.setTelemetry((prev) => ({
                  ...prev,
                  lastEndpoint: endpoint,
                  lastLatencyMs: latencyMs,
                  ...(audit
                    ? {
                        lastAdvisorAudit: audit.cedarAudit,
                        lastAdvisorMode: audit.advisorMode,
                        lastAdvisorEngine: audit.engineLabel,
                      }
                    : {}),
                }))
              }
            />
          </div>
        </main>
      ) : null}

      <footer className="border-t border-[#111418]/12 bg-[#F4F2EC] px-4 py-1.5 text-[10.5px] text-[#5A6068] sm:px-5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <span>
            Weather by Open-Meteo (CC BY 4.0) · Terrain by Copernicus DEM GLO-90 · Meteorological
            risk estimate, not an asphalt sensor. Local police barriers supersede.
          </span>
          {c.evaluation ? (
            <span className="font-mono text-[10.5px] text-[#474D54] tabular-nums">
              {copy.updatedAgo(c.evaluation.dataFreshness.ageMinutes)}
            </span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
