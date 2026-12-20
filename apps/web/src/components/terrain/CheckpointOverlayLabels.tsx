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
            className={`pointer-events-auto absolute flex items-center gap-1 rounded border transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
              isSelected
                ? 'z-20 border-[#0369A1] bg-[#FAF9F5] px-2 py-0.5 text-[10px] font-semibold text-[#111418] ring-1 ring-[#0369A1]/25'
                : 'border-[#111418]/18 bg-[#FAF9F5]/95 p-1 text-[10px] text-[#111418] hover:border-[#111418]/40 sm:gap-1.5 sm:px-2 sm:py-0.5'
            }`}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full sm:h-1.5 sm:w-1.5"
              style={{ backgroundColor: style.accentHex }}
              aria-hidden="true"
            />
            <span
              className={`whitespace-nowrap font-medium ${isSelected ? 'inline' : 'hidden sm:inline'}`}
            >
              {lang === 'hi' ? cp.nameHi : cp.name}
            </span>
            <span
              className={`font-mono text-[9.5px] text-[#5A6068] tabular-nums ${
                isSelected ? 'inline' : 'hidden sm:inline'
              }`}
            >
              {cp.elevationM.toLocaleString()}m
            </span>
            {!cp.hasMobileNetwork ? (
              <WifiOff
                className={`h-2.5 w-2.5 shrink-0 text-[#9A4A06] ${isSelected ? 'inline' : 'hidden sm:inline'}`}
                aria-label="No mobile signal"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
