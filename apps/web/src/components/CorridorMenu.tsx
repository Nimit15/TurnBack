'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CorridorSummaryItem, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface CorridorMenuProps {
  corridors: readonly CorridorDefinition[];
  corridorSummaries: readonly CorridorSummaryItem[];
  selectedCorridorId: string;
  onSelectCorridor: (id: string) => void;
  lang: Language;
}

export function CorridorMenu({
  corridors,
  corridorSummaries,
  selectedCorridorId,
  onSelectCorridor,
  lang,
}: CorridorMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeCorridor = corridors.find((c) => c.id === selectedCorridorId) ?? corridors[0]!;
  const activeSummary = corridorSummaries.find((s) => s.id === activeCorridor.id)?.liveSummary;
  const activeDotColor = activeSummary
    ? VERDICT_STYLES[activeSummary.verdict].accentHex
    : '#38BDF8';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative min-w-0 flex-1 sm:flex-initial">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Select Himalayan Corridor"
        className="flex w-full max-w-[280px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0D1117] px-2.5 py-1.5 text-left text-xs font-medium text-slate-100 transition hover:border-white/20 sm:w-auto sm:gap-2"
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: activeDotColor }}
        />
        <span className="truncate">
          {lang === 'hi' ? activeCorridor.nameHi : activeCorridor.name}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="absolute left-0 top-full z-40 mt-2 w-[310px] max-w-[calc(100vw-24px)] rounded-xl border border-white/[0.1] bg-[#0B0F14]/95 p-1.5 shadow-2xl backdrop-blur-xl"
          >
            {corridors.map((corridor) => {
              const minEl = Math.min(...corridor.checkpoints.map((c) => c.elevationM));
              const maxEl = Math.max(...corridor.checkpoints.map((c) => c.elevationM));
              const summary = corridorSummaries.find((s) => s.id === corridor.id)?.liveSummary;
              const dotHex = summary ? VERDICT_STYLES[summary.verdict].accentHex : '#64748B';
              const isSelected = corridor.id === selectedCorridorId;

              return (
                <button
                  key={corridor.id}
                  type="button"
                  onClick={() => {
                    onSelectCorridor(corridor.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'bg-white/[0.08] text-slate-100'
                      : 'text-slate-300 hover:bg-white/[0.04] hover:text-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dotHex }}
                      />
                      <span className="truncate text-xs font-semibold">
                        {lang === 'hi' ? corridor.nameHi : corridor.name}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-4 font-mono text-[10px] text-slate-400 tabular-nums">
                      {minEl.toLocaleString()}–{maxEl.toLocaleString()}m · {corridor.state}
                    </div>
                  </div>
                  {isSelected ? <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" /> : null}
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
