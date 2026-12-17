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
  isPlaying: boolean;
  onTogglePlay: () => void;
  lang: Language;
  className?: string;
}

export function TimeScrubberDock({
  corridor,
  timeline,
  selectedHourIdx,
  onChangeHourIdx,
  selectedCheckpointId,
  onSelectCheckpoint,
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
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-0.5 text-[11px]">
          <Snowflake className="h-3 w-3 text-sky-300" />
          <span className="text-slate-300">{copy.freezingLevelLabel}:</span>
          <span className="font-mono tabular-nums font-bold text-sky-300">
            {freezingM.toLocaleString()} m
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-2.5">
        <span className="font-mono tabular-nums text-[10px] text-slate-500">06:00</span>
        <input
          type="range"
          min={0}
          max={Math.max(0, timeline.length - 1)}
          value={clampedIdx}
          onChange={(e) => onChangeHourIdx(Number(e.target.value))}
          aria-label={copy.scrubberHourLabel}
          className="turnback-scrubber flex-1"
        />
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
