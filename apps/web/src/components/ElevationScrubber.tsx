'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { Pause, Play, Radio, WifiOff } from 'lucide-react';
import { SURFACE_HAZARD_LABELS, UI_COPY, VERDICT_SHORT_LABELS } from '../lib/i18n';
import type { EvaluateApiResponse, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';
import { ElevationMobileList } from './ElevationMobileList';
import { ElevationSvgChart } from './ElevationSvgChart';

interface ElevationScrubberProps {
  corridor: CorridorDefinition;
  evaluation: EvaluateApiResponse;
  selectedHourIdx: number;
  onChangeHourIdx: (idx: number) => void;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  lang: Language;
}

export function ElevationScrubber({
  corridor,
  evaluation,
  selectedHourIdx,
  onChangeHourIdx,
  selectedCheckpointId,
  onSelectCheckpoint,
  isPlaying,
  onTogglePlay,
  lang,
}: ElevationScrubberProps) {
  const copy = UI_COPY[lang];
  const timeline = evaluation.hourlyTimeline;
  const clampedIdx = Math.max(0, Math.min(timeline.length - 1, selectedHourIdx));
  const activeSlot = timeline[clampedIdx] ?? timeline[0];

  if (!activeSlot) {
    return null;
  }

  const checkpoints = corridor.checkpoints;
  const rawMinEl = Math.min(...checkpoints.map((c) => c.elevationM));
  const rawMaxEl = Math.max(...checkpoints.map((c) => c.elevationM));
  const minEl = Math.max(0, Math.floor((rawMinEl - 250) / 250) * 250);
  const maxEl = Math.ceil((rawMaxEl + 450) / 250) * 250;
  const elSpan = Math.max(500, maxEl - minEl);
  const freezingM = activeSlot.corridorFreezingLevelM;

  const selectedCp =
    checkpoints.find((c) => c.id === selectedCheckpointId) ?? checkpoints[checkpoints.length - 1]!;
  const selectedEval = activeSlot.checkpoints.find((c) => c.checkpointId === selectedCp.id);
  const selectedTelemetry = evaluation.telemetryByCheckpoint?.[selectedCp.id]?.find(
    (t) => t.timeIst === activeSlot.timeIst,
  );
  const selectedStyle = VERDICT_STYLES[selectedEval?.verdict ?? 'GO'];

  return (
    <section
      className="rounded-xl border border-slate-800 bg-[#131B24] p-4"
      aria-label={copy.elevationTitle}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">{copy.elevationTitle}</h2>
          <p className="tabular-nums text-xs text-slate-400">
            {copy.freezingLevelLabel}:{' '}
            <span className="font-semibold text-sky-300">{freezingM.toLocaleString()} m</span> ·{' '}
            <span>{activeSlot.timeIst.slice(11, 16)} IST</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onTogglePlay}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/60 hover:text-sky-200"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isPlaying ? copy.pauseLabel : copy.playLabel}
        </button>
      </div>

      <ElevationSvgChart
        corridor={corridor}
        activeSlot={activeSlot}
        selectedCheckpointId={selectedCp.id}
        onSelectCheckpoint={onSelectCheckpoint}
        minEl={minEl}
        elSpan={elSpan}
        lang={lang}
      />

      <ElevationMobileList
        corridor={corridor}
        activeSlot={activeSlot}
        selectedCheckpointId={selectedCp.id}
        onSelectCheckpoint={onSelectCheckpoint}
        minEl={minEl}
        elSpan={elSpan}
        lang={lang}
      />

      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0B1117] px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-400">{copy.scrubberHourLabel}</span>
          <span className="tabular-nums rounded bg-sky-500/15 px-2 py-0.5 font-bold text-sky-300">
            {activeSlot.timeIst.slice(11, 16)} IST
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, timeline.length - 1)}
          value={clampedIdx}
          onChange={(e) => onChangeHourIdx(Number(e.target.value))}
          aria-label={copy.scrubberHourLabel}
          className="h-2 w-full cursor-pointer accent-sky-400"
        />
        <div className="tabular-nums mt-1 flex justify-between text-[10px] text-slate-500">
          <span>06:00</span>
          <span>10:00</span>
          <span>14:00</span>
          <span>18:00</span>
          <span>22:00 IST</span>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0B1117] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-100">
              {lang === 'hi' ? selectedCp.nameHi : selectedCp.name}
            </span>
            <span className="tabular-nums text-xs text-slate-400">
              {selectedCp.elevationM.toLocaleString()}m · {selectedCp.distanceFromStartKm} km
            </span>
            {selectedCp.hasMobileNetwork ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Radio className="h-3 w-3" />
                Signal OK
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                <WifiOff className="h-3 w-3" />
                {copy.noSignal} (Shelter: {selectedCp.shelterTown})
              </span>
            )}
          </div>
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${selectedStyle.badgeBg} ${selectedStyle.badgeText} ${selectedStyle.badgeBorder}`}
          >
            {VERDICT_SHORT_LABELS[lang][selectedEval?.verdict ?? 'GO']}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <MetricCell
            label={copy.tempLabel}
            value={selectedTelemetry ? `${selectedTelemetry.temperature2m.toFixed(1)}°C` : '—'}
          />
          <MetricCell
            label={copy.soilTempLabel}
            value={selectedTelemetry ? `${selectedTelemetry.soilTemperature0cm.toFixed(1)}°C` : '—'}
          />
          <MetricCell
            label={copy.snowfallLabel}
            value={selectedTelemetry ? `${selectedTelemetry.snowfallCm.toFixed(2)} cm` : '—'}
          />
          <MetricCell
            label={copy.visibilityLabel}
            value={
              selectedTelemetry ? `${(selectedTelemetry.visibilityM / 1000).toFixed(1)} km` : '—'
            }
          />
          <MetricCell
            label={copy.hazardLabel}
            value={selectedEval ? SURFACE_HAZARD_LABELS[selectedEval.surfaceHazard] : '—'}
          />
          <MetricCell
            label={copy.riskScoreLabel}
            value={selectedEval ? `${selectedEval.riskScore}/100` : '—'}
          />
        </div>
      </div>
    </section>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-800/80 bg-[#131B24] px-2.5 py-1.5">
      <div className="text-[10px] text-slate-400">{label}</div>
      <div className="tabular-nums truncate text-xs font-semibold text-slate-100">{value}</div>
    </div>
  );
}
