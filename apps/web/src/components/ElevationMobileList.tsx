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
    <div className="space-y-2 sm:hidden">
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
            className={`w-full rounded-lg border p-2.5 text-left transition ${
              isSelected ? 'border-sky-500/70 bg-sky-500/10' : 'border-slate-800 bg-[#0B1117]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">
                {lang === 'hi' ? cp.nameHi : cp.name}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
              >
                {VERDICT_SHORT_LABELS[lang][cpEval?.verdict ?? 'GO']}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="tabular-nums font-medium text-slate-300">{cp.elevationM}m</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${widthPct}%`, backgroundColor: style.accentHex }}
                />
              </div>
              {aboveFreeze ? <span className="text-sky-300">≤0°C</span> : null}
              {!cp.hasMobileNetwork ? (
                <span className="text-amber-300">{copy.noSignal}</span>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
