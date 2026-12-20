'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { UI_COPY, VERDICT_SHORT_LABELS } from '../lib/i18n';
import type { Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface ElevationMobileListProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  minEl: number;
  elSpan: number;
  lang: Language;
}

export function ElevationMobileList({
  corridor,
  activeSlot,
  selectedCheckpointId,
  onSelectCheckpoint,
  minEl,
  elSpan,
  lang,
}: ElevationMobileListProps) {
  const copy = UI_COPY[lang];
  const freezingM = activeSlot.corridorFreezingLevelM;

  return (
    <div className="space-y-1.5 sm:hidden">
      {corridor.checkpoints.map((cp) => {
        const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
        const style = VERDICT_STYLES[cpEval?.verdict ?? 'GO'];
        const isSelected = cp.id === selectedCheckpointId;
        const aboveFreeze = cp.elevationM >= freezingM;
        const widthPct = Math.max(18, Math.round(((cp.elevationM - minEl) / elSpan) * 100));

        return (
          <button
            key={cp.id}
            type="button"
            onClick={() => onSelectCheckpoint(cp.id)}
            className={`w-full rounded-md border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
              isSelected
                ? 'border-[#0369A1] bg-[#FAF9F5]'
                : 'border-[#111418]/12 bg-[#FAF9F5]/80 hover:border-[#111418]/25'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[#111418]">
                {lang === 'hi' ? cp.nameHi : cp.name}
              </span>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
              >
                {VERDICT_SHORT_LABELS[lang][cpEval?.verdict ?? 'GO']}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#5A6068]">
              <span className="font-mono font-medium text-[#111418] tabular-nums">
                {cp.elevationM.toLocaleString()}m
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#111418]/10">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${widthPct}%`, backgroundColor: style.accentHex }}
                />
              </div>
              {aboveFreeze ? <span className="font-mono text-[#0369A1]">≤0°C</span> : null}
              {!cp.hasMobileNetwork ? (
                <span className="font-medium text-[#9A4A06]">{copy.noSignal}</span>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
