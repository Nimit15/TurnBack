'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Download, Mountain, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { UI_COPY } from '../lib/i18n';
import type { CorridorSummaryItem, DemoMode, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface TopNavBarProps {
  corridors: readonly CorridorDefinition[];
  corridorSummaries: readonly CorridorSummaryItem[];
  selectedCorridorId: string;
  onSelectCorridor: (id: string) => void;
  demoMode: DemoMode;
  onSelectMode: (mode: DemoMode) => void;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  isOffline: boolean;
  hasOfflineCache: boolean;
  onDownloadCard: () => void;
  canDownloadCard: boolean;
}

const DEMO_MODES: readonly DemoMode[] = ['live', 'dec6_replay', 'barrier_demo'];

export function TopNavBar({
  corridors,
  corridorSummaries,
  selectedCorridorId,
  onSelectCorridor,
  demoMode,
  onSelectMode,
  lang,
  onToggleLang,
  isOffline,
  hasOfflineCache,
  onDownloadCard,
  canDownloadCard,
}: TopNavBarProps) {
  const copy = UI_COPY[lang];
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
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090B0E]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#0D1117] text-sky-400">
              <Mountain className="h-4 w-4" />
            </div>
            <span className="hidden text-sm font-bold tracking-tight text-slate-100 sm:inline">
              TurnBack
            </span>
          </div>

          <span className="hidden h-4 w-px shrink-0 bg-white/[0.1] sm:inline-block" />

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
                    const summary = corridorSummaries.find(
                      (s) => s.id === corridor.id,
                    )?.liveSummary;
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
                        {isSelected ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        ) : null}
                      </button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {isOffline ? (
            <span className="hidden items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 xl:inline-flex">
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          ) : null}
        </div>

        <div
          className="hidden items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0D1117] p-0.5 lg:flex"
          role="group"
          aria-label={copy.demoBarLabel}
        >
          {DEMO_MODES.map((mode) => {
            const active = demoMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSelectMode(mode)}
                className={`relative rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  active ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="mode-pill"
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className={`absolute inset-0 rounded-md border ${
                      mode === 'live'
                        ? 'border-emerald-500/40 bg-emerald-500/15'
                        : 'border-amber-500/40 bg-amber-500/15'
                    }`}
                  />
                ) : null}
                <span className="relative z-10">{copy.modesShort[mode]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#0D1117] p-0.5"
            role="group"
            aria-label="Language"
          >
            {(['en', 'hi'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onToggleLang(code)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  lang === code
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {code === 'en' ? 'EN' : 'हिं'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!canDownloadCard}
            onClick={onDownloadCard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0D1117] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/50 hover:text-sky-200 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">{copy.offlineCardShort}</span>
            {hasOfflineCache ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title={copy.offlineReady} />
            ) : null}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-white/[0.06] px-3 py-1.5 lg:hidden">
        {DEMO_MODES.map((mode) => {
          const active = demoMode === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onSelectMode(mode)}
              className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                active
                  ? mode === 'live'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {copy.modesShort[mode]}
            </button>
          );
        })}
      </div>
    </header>
  );
}
