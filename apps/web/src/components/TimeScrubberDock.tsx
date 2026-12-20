'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { Pause, Play } from 'lucide-react';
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
  const clamped = Math.max(0, Math.min(timeline.length - 1, selectedHourIdx));
  const activeSlot = timeline[clamped];
  if (!activeSlot) return null;

  const turnBackPct = (() => {
    if (!turnBackTimeIst || timeline.length < 2) return null;
    const tbH = Number(turnBackTimeIst.slice(11, 13)) + Number(turnBackTimeIst.slice(14, 16)) / 60;
    const startH = Number(timeline[0]!.timeIst.slice(11, 13));
    const endH = Number(timeline[timeline.length - 1]!.timeIst.slice(11, 13));
    const pct = ((tbH - startH) / Math.max(1, endH - startH)) * 100;
    return pct >= 0 && pct <= 100 ? pct : null;
  })();

  return (
    <section
      aria-label="Hourly timeline and freezing level scrubber"
      className={`border-t border-[#111418]/12 bg-[#FAF9F5] px-4 py-2.5 sm:px-5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? copy.pauseLabel : copy.playLabel}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-[#111418]/18 bg-[#F4F2EC] px-2.5 text-xs font-semibold text-[#111418] transition-colors hover:bg-[#ECE9E0] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
          >
            {isPlaying ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3" aria-hidden="true" />
            )}
            <span className="font-mono text-xs tabular-nums">
              {activeSlot.timeIst.slice(11, 16)} IST
            </span>
          </button>

          <span className="font-mono text-xs font-semibold text-[#0369A1] tabular-nums">
            {copy.freezingLevelLabel}: {activeSlot.corridorFreezingLevelM.toLocaleString()} m
          </span>
        </div>

        <div className="hidden flex-wrap items-center gap-1 md:flex">
          {corridor.checkpoints.map((cp) => {
            const active = cp.id === selectedCheckpointId;
            return (
              <button
                key={cp.id}
                type="button"
                onClick={() => onSelectCheckpoint(cp.id)}
                className={`rounded border px-2 py-0.5 text-[10.5px] transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                  active
                    ? 'border-[#111418] bg-[#111418] font-medium text-[#FAF9F5]'
                    : 'border-[#111418]/12 bg-[#F4F2EC] text-[#474D54] hover:border-[#111418]/30 hover:text-[#111418]'
                }`}
              >
                {lang === 'hi' ? cp.nameHi : cp.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative mt-2.5">
        <div
          aria-hidden="true"
          className="grid h-2.5 w-full overflow-hidden rounded-[2px] border border-[#111418]/12"
          style={{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }}
        >
          {timeline.map((slot) => (
            <div
              key={slot.timeIst}
              className="border-r border-[#FAF9F5]/55 last:border-r-0"
              style={{ backgroundColor: VERDICT_STYLES[slot.worstVerdict].accentHex }}
              title={`${slot.timeIst.slice(11, 16)} IST · ${slot.worstVerdict}`}
            />
          ))}
        </div>

        {turnBackPct !== null && turnBackTimeIst ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[-3px] z-10 flex flex-col items-center"
            style={{ left: `${turnBackPct}%`, transform: 'translateX(-50%)' }}
          >
            <div className="h-4 w-[2px] bg-[#111418]" />
          </div>
        ) : null}

        <input
          type="range"
          min={0}
          max={Math.max(0, timeline.length - 1)}
          step={1}
          value={clamped}
          onChange={(e) => onChangeHourIdx(Number(e.target.value))}
          aria-label="Inspect hour IST"
          className="turnback-scrubber absolute inset-x-0 top-[-6px]"
        />
      </div>

      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#5A6068] tabular-nums">
        <span>06:00</span>
        <span>10:00</span>
        <span className="font-semibold text-[#111418]">
          {turnBackTimeIst
            ? `${copy.turnBackTickLabel} · ${turnBackTimeIst.slice(11, 16)} IST`
            : '14:00'}
        </span>
        <span>18:00</span>
        <span>22:00</span>
      </div>
    </section>
  );
}
