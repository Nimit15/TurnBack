'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import { useTurnBackController } from '../lib/useTurnBackController';
import { ElevationScrubber } from './ElevationScrubber';
import { HeroVerdictCard } from './HeroVerdictCard';
import { InspectorPanel } from './InspectorPanel';
import { TopNavBar } from './TopNavBar';
import { TripControlBar } from './TripControlBar';

export function TurnBackDashboard() {
  const c = useTurnBackController();
  const copy = UI_COPY[c.lang];

  return (
    <div className="min-h-screen bg-[#0B1117] text-slate-100">
      <TopNavBar
        corridors={c.corridors}
        selectedCorridorId={c.selectedCorridorId}
        onSelectCorridor={c.handleSelectCorridor}
        demoMode={c.demoMode}
        onSelectMode={c.handleSelectMode}
        lang={c.lang}
        onToggleLang={c.setLang}
        isOffline={c.isOffline}
      />

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4 sm:px-6">
        <TripControlBar
          vehicle={c.vehicle}
          onChangeVehicle={c.setVehicle}
          snowChains={c.snowChains}
          onToggleChains={c.setSnowChains}
          departHour={c.departHour}
          onChangeDepartHour={c.setDepartHour}
          lang={c.lang}
        />

        {c.errorMsg && !c.evaluation ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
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
        ) : null}

        {c.loading && !c.evaluation ? (
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-xl border border-slate-800 bg-[#131B24]" />
            <div className="h-72 animate-pulse rounded-xl border border-slate-800 bg-[#131B24]" />
          </div>
        ) : null}

        {c.evaluation ? (
          <>
            <HeroVerdictCard
              corridor={c.activeCorridor}
              evaluation={c.evaluation}
              lang={c.lang}
              hasOfflineCache={c.hasOfflineCache}
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <ElevationScrubber
                  corridor={c.activeCorridor}
                  evaluation={c.evaluation}
                  selectedHourIdx={c.selectedHourIdx}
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

              <div className="lg:col-span-4">
                <InspectorPanel
                  corridor={c.activeCorridor}
                  reports={c.evaluation.activeReports}
                  vehicle={c.vehicle}
                  snowChains={c.snowChains}
                  departHourIst={c.evaluation.departHourIst}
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
            </div>
          </>
        ) : null}
      </main>

      <footer className="mt-6 border-t border-slate-800/80 bg-[#0B1117] px-4 py-4 text-center text-xs text-slate-400 sm:px-6">
        <div className="mx-auto max-w-5xl">{copy.footerDisclaimer}</div>
      </footer>
    </div>
  );
}
