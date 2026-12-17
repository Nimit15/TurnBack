'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { UI_COPY } from '../lib/i18n';
import { downloadPocketCard } from '../lib/pocketCard';
import { useTurnBackController } from '../lib/useTurnBackController';
import { FloatingControlsHud } from './FloatingControlsHud';
import { FloatingVerdictHud } from './FloatingVerdictHud';
import { TelemetryRail } from './TelemetryRail';
import { TimeScrubberDock } from './TimeScrubberDock';
import { TopNavBar } from './TopNavBar';
import { StageView } from './terrain/StageView';

export function TurnBackDashboard() {
  const c = useTurnBackController();
  const copy = UI_COPY[c.lang];
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [resetSignal, setResetSignal] = useState<number>(0);

  const timeline = c.evaluation?.hourlyTimeline ?? [];
  const clampedHourIdx = Math.max(0, Math.min(timeline.length - 1, c.selectedHourIdx));
  const activeSlot = timeline[clampedHourIdx] ?? timeline[0] ?? null;

  const maxSnowfallCm = useMemo(() => {
    if (!c.evaluation?.telemetryByCheckpoint || !activeSlot) return 0;
    let peak = 0;
    for (const cp of c.activeCorridor.checkpoints) {
      const point = c.evaluation.telemetryByCheckpoint[cp.id]?.find(
        (t) => t.timeIst === activeSlot.timeIst,
      );
      if (point && point.snowfallCm > peak) peak = point.snowfallCm;
    }
    return peak;
  }, [c.evaluation, c.activeCorridor, activeSlot]);

  return (
    <div className="flex min-h-screen flex-col bg-[#090B0E] text-slate-100">
      <TopNavBar
        corridors={c.corridors}
        corridorSummaries={c.corridorSummaries}
        selectedCorridorId={c.selectedCorridorId}
        onSelectCorridor={c.handleSelectCorridor}
        demoMode={c.demoMode}
        onSelectMode={c.handleSelectMode}
        lang={c.lang}
        onToggleLang={c.setLang}
        isOffline={c.isOffline}
        hasOfflineCache={c.hasOfflineCache}
        canDownloadCard={Boolean(c.evaluation)}
        onDownloadCard={() => {
          if (c.evaluation) {
            downloadPocketCard(c.activeCorridor, c.evaluation, c.lang);
          }
        }}
      />

      {c.errorMsg && !c.evaluation ? (
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center p-6">
          <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-400" />
              <span>{c.errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void c.loadEvaluation()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/50 bg-red-500/20 px-3 py-1.5 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </main>
      ) : null}

      {c.loading && !c.evaluation ? (
        <main className="grid flex-1 grid-cols-1 lg:grid-cols-12">
          <div className="h-[360px] animate-pulse bg-[#090B0E] lg:col-span-8 lg:h-[calc(100vh-92px)]" />
          <div className="h-[360px] animate-pulse border-t border-white/[0.08] bg-[#0D1117] lg:col-span-4 lg:h-[calc(100vh-92px)] lg:border-t-0 lg:border-l" />
        </main>
      ) : null}

      {c.evaluation && activeSlot ? (
        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:h-[calc(100vh-92px)] lg:flex-row lg:overflow-hidden">
          <div className="flex flex-col lg:w-[65%] lg:flex-1">
            <div className="space-y-2.5 border-b border-white/[0.08] bg-[#090B0E] p-3 lg:hidden">
              <FloatingVerdictHud
                corridor={c.activeCorridor}
                evaluation={c.evaluation}
                lang={c.lang}
              />
              <FloatingControlsHud
                vehicle={c.vehicle}
                onChangeVehicle={c.setVehicle}
                snowChains={c.snowChains}
                onToggleChains={c.setSnowChains}
                departHour={c.departHour}
                onChangeDepartHour={c.setDepartHour}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onResetView={() => setResetSignal((n) => n + 1)}
                lang={c.lang}
              />
            </div>

            <div className="relative h-[280px] w-full overflow-hidden bg-[#090B0E] lg:h-full lg:flex-1">
              <StageView
                corridor={c.activeCorridor}
                activeSlot={activeSlot}
                selectedCheckpointId={c.selectedCheckpointId}
                onSelectCheckpoint={c.setSelectedCheckpointId}
                maxSnowfallCm={maxSnowfallCm}
                viewMode={viewMode}
                onForce2D={() => setViewMode('2d')}
                resetSignal={resetSignal}
                lang={c.lang}
              />

              <FloatingVerdictHud
                corridor={c.activeCorridor}
                evaluation={c.evaluation}
                lang={c.lang}
                className="pointer-events-auto absolute left-4 top-4 z-10 hidden max-w-[390px] lg:block"
              />

              <FloatingControlsHud
                vehicle={c.vehicle}
                onChangeVehicle={c.setVehicle}
                snowChains={c.snowChains}
                onToggleChains={c.setSnowChains}
                departHour={c.departHour}
                onChangeDepartHour={c.setDepartHour}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onResetView={() => setResetSignal((n) => n + 1)}
                lang={c.lang}
                className="pointer-events-auto absolute right-4 top-4 z-10 hidden lg:flex"
              />

              <TimeScrubberDock
                corridor={c.activeCorridor}
                timeline={c.evaluation.hourlyTimeline}
                selectedHourIdx={clampedHourIdx}
                onChangeHourIdx={(idx) => {
                  c.setIsPlaying(false);
                  c.setSelectedHourIdx(idx);
                }}
                selectedCheckpointId={c.selectedCheckpointId}
                onSelectCheckpoint={c.setSelectedCheckpointId}
                isPlaying={c.isPlaying}
                onTogglePlay={() => c.setIsPlaying((p) => !p)}
                lang={c.lang}
                className="pointer-events-auto absolute inset-x-4 bottom-4 z-10 hidden lg:block"
              />
            </div>

            <div className="border-t border-white/[0.08] bg-[#090B0E] p-3 lg:hidden">
              <TimeScrubberDock
                corridor={c.activeCorridor}
                timeline={c.evaluation.hourlyTimeline}
                selectedHourIdx={clampedHourIdx}
                onChangeHourIdx={(idx) => {
                  c.setIsPlaying(false);
                  c.setSelectedHourIdx(idx);
                }}
                selectedCheckpointId={c.selectedCheckpointId}
                onSelectCheckpoint={c.setSelectedCheckpointId}
                isPlaying={c.isPlaying}
                onTogglePlay={() => c.setIsPlaying((p) => !p)}
                lang={c.lang}
              />
            </div>
          </div>

          <div className="lg:w-[35%] lg:max-w-[520px] lg:shrink-0">
            <TelemetryRail
              corridor={c.activeCorridor}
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
              onSubmitReport={c.handleSubmitReport}
              onAdvisorTelemetry={(endpoint, latencyMs) =>
                c.setTelemetry((prev) => ({
                  ...prev,
                  lastEndpoint: endpoint,
                  lastLatencyMs: latencyMs,
                }))
              }
            />
          </div>
        </main>
      ) : null}

      <footer className="border-t border-white/[0.08] bg-[#090B0E] px-4 py-2 text-[11px] text-slate-400">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <span>{copy.footerDisclaimer}</span>
          {c.evaluation ? (
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {copy.updatedAgo(c.evaluation.dataFreshness.ageMinutes)} ·{' '}
              {c.evaluation.meta.storageBackend}
            </span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
