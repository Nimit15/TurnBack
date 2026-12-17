'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { WifiOff } from 'lucide-react';
import type { MutableRefObject } from 'react';
import type { Language } from '../../lib/types';
import { VERDICT_STYLES } from '../../lib/verdictTheme';

interface CheckpointOverlayLabelsProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  lang: Language;
  labelElsRef: MutableRefObject<Record<string, HTMLButtonElement | null>>;
  onSelect: (checkpointId: string) => void;
}

export function CheckpointOverlayLabels({
  corridor,
  activeSlot,
  selectedCheckpointId,
  lang,
  labelElsRef,
  onSelect,
}: CheckpointOverlayLabelsProps) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {corridor.checkpoints.map((cp) => {
        const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
        const style = VERDICT_STYLES[cpEval?.verdict ?? 'GO'];
        const isSelected = cp.id === selectedCheckpointId;
        return (
          <button
            key={cp.id}
            ref={(el) => {
              labelElsRef.current[cp.id] = el;
            }}
            type="button"
            onClick={() => onSelect(cp.id)}
            style={{ opacity: 0, left: 0, top: 0 }}
            className={`pointer-events-auto absolute flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] backdrop-blur-md transition-colors ${
              isSelected
                ? 'border-sky-400/70 bg-[#0B0F14]/90 text-slate-100 shadow-lg shadow-sky-950/40'
                : 'border-white/[0.1] bg-[#0B0F14]/75 text-slate-300 hover:border-white/25'
            }`}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: style.accentHex }}
            />
            <span
              className={`font-medium whitespace-nowrap ${isSelected ? 'inline' : 'hidden sm:inline'}`}
            >
              {lang === 'hi' ? cp.nameHi : cp.name}
            </span>
            <span className="font-mono text-[9px] text-slate-400 tabular-nums">
              {cp.elevationM.toLocaleString()}m
            </span>
            {!cp.hasMobileNetwork ? (
              <WifiOff className="h-2.5 w-2.5 shrink-0 text-amber-400" aria-label="No signal" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
