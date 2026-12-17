'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { Pause, Play, Snowflake, WifiOff } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface TimeScrubberDockProps {
  corridor: CorridorDefinition;
  timeline: readonly HourlyTimelineSlot[];
  selectedHourIdx: number;
  onChangeHourIdx: (idx: number) => void;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  turnBackTimeIst: string | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  lang: Language;
  className?: string;
}

function computeTurnBackPercent(turnBackTimeIst: string | null, slotCount: number): number | null {
  if (!turnBackTimeIst || slotCount < 2) return null;
  const hh = Number(turnBackTimeIst.slice(11, 13));
  const mm = Number(turnBackTimeIst.slice(14, 16));
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const hourDecimal = hh + mm / 60;
  const span = Math.max(1, slotCount - 1);
  const pct = ((hourDecimal - 6) / span) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function TimeScrubberDock({
  corridor,
  timeline,
  selectedHourIdx,
  onChangeHourIdx,
  selectedCheckpointId,
  onSelectCheckpoint,
  turnBackTimeIst,
  isPlaying,
  onTogglePlay,
  lang,
  className = '',
}: TimeScrubberDockProps) {
  const copy = UI_COPY[lang];
  const clampedIdx = Math.max(0, Math.min(timeline.length - 1, selectedHourIdx));
  const activeSlot = timeline[clampedIdx] ?? timeline[0];

  if (!activeSlot) return null;

  const freezingM = activeSlot.corridorFreezingLevelM;
  const turnBackPct = computeTurnBackPercent(turnBackTimeIst, timeline.length);

  return (
    <section
      aria-label={copy.scrubberHourLabel}
      className={`rounded-xl border border-white/[0.08] bg-[#0B0F14]/80 px-3.5 py-2.5 backdrop-blur-md ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? copy.pauseLabel : copy.playLabel}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.05] text-slate-200 transition hover:border-sky-400/50 hover:text-sky-200"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <span className="font-mono tabular-nums text-xs font-bold text-slate-100">
            {activeSlot.timeIst.slice(11, 16)} IST
          </span>
          {turnBackTimeIst ? (
            <span className="font-mono tabular-nums rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              {copy.turnBackTickLabel} {turnBackTimeIst.slice(11, 16)}
            </span>
          ) : null}
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-0.5 text-[11px]">
          <Snowflake className="h-3 w-3 text-sky-300" />
          <span className="text-slate-300">{copy.freezingLevelLabel}:</span>
          <span className="font-mono tabular-nums font-bold text-sky-300">
            {freezingM.toLocaleString()} m
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2.5">
        <span className="font-mono tabular-nums text-[10px] text-slate-500">06:00</span>
        <div className="relative flex flex-1 items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 flex h-1.5 overflow-hidden rounded-full border border-white/[0.08]"
          >
            {timeline.map((slot) => (
              <span
                key={slot.timeIst}
                className="h-full flex-1 opacity-85 transition-colors"
                style={{ backgroundColor: VERDICT_STYLES[slot.worstVerdict].accentHex }}
              />
            ))}
          </div>
          {turnBackPct !== null ? (
            <span
              aria-hidden="true"
              title={`${copy.turnBackTickLabel} ${turnBackTimeIst?.slice(11, 16)} IST`}
              style={{ left: `${turnBackPct.toFixed(2)}%` }}
              className="pointer-events-none absolute top-1/2 z-10 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
            />
          ) : null}
          <input
            type="range"
            min={0}
            max={Math.max(0, timeline.length - 1)}
            value={clampedIdx}
            onChange={(e) => onChangeHourIdx(Number(e.target.value))}
            aria-label={copy.scrubberHourLabel}
            className="turnback-scrubber relative z-20 flex-1"
          />
        </div>
        <span className="font-mono tabular-nums text-[10px] text-slate-500">22:00</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {corridor.checkpoints.map((cp) => {
          const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
          const style = VERDICT_STYLES[cpEval?.verdict ?? 'GO'];
          const isSelected = cp.id === selectedCheckpointId;
          return (
            <button
              key={cp.id}
              type="button"
              onClick={() => onSelectCheckpoint(cp.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] transition ${
                isSelected
                  ? 'border-sky-400/60 bg-sky-500/15 text-slate-100'
                  : 'border-white/[0.08] bg-black/25 text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: style.accentHex }}
              />
              <span className="font-medium">{lang === 'hi' ? cp.nameHi : cp.name}</span>
              {!cp.hasMobileNetwork ? (
                <WifiOff className="h-2.5 w-2.5 text-amber-400" aria-label={copy.noSignal} />
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
