'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { Mountain, WifiOff } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { CorridorSummaryItem, DemoMode, Language } from '../lib/types';

interface TopNavBarProps {
  corridors: readonly (CorridorSummaryItem | CorridorDefinition)[];
  selectedCorridorId: string;
  onSelectCorridor: (id: string) => void;
  demoMode: DemoMode;
  onSelectMode: (mode: DemoMode) => void;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  isOffline: boolean;
}

const DEMO_MODES: readonly DemoMode[] = ['live', 'dec6_replay', 'barrier_demo'];

export function TopNavBar({
  corridors,
  selectedCorridorId,
  onSelectCorridor,
  demoMode,
  onSelectMode,
  lang,
  onToggleLang,
  isOffline,
}: TopNavBarProps) {
  const copy = UI_COPY[lang];

  return (
    <header className="border-b border-slate-800 bg-[#0B1117]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#131B24] text-sky-400">
              <Mountain className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-100">TurnBack</span>
                {isOffline ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    <WifiOff className="h-3 w-3" />
                    {copy.browserOffline}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-400">{copy.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#131B24] p-1"
              role="group"
              aria-label={copy.demoBarLabel}
            >
              {DEMO_MODES.map((mode) => {
                const active = demoMode === mode;
                const activeStyle =
                  mode === 'live'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSelectMode(mode)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? activeStyle
                        : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                    }`}
                  >
                    {copy.modes[mode]}
                  </button>
                );
              })}
            </div>

            <div
              className="inline-flex rounded-lg border border-slate-800 bg-[#131B24] p-1"
              role="group"
              aria-label="Language"
            >
              {(['en', 'hi'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onToggleLang(code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    lang === code
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {code === 'en' ? 'EN' : 'हिंदी'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <nav className="flex gap-1.5 overflow-x-auto pb-0.5" aria-label="Himalayan Corridors">
          {corridors.map((corridor) => {
            const minEl = Math.min(...corridor.checkpoints.map((c) => c.elevationM));
            const maxEl = Math.max(...corridor.checkpoints.map((c) => c.elevationM));
            const active = corridor.id === selectedCorridorId;
            const title = lang === 'hi' ? corridor.nameHi : corridor.name;
            return (
              <button
                key={corridor.id}
                type="button"
                onClick={() => onSelectCorridor(corridor.id)}
                className={`flex shrink-0 flex-col rounded-lg border px-3 py-1.5 text-left transition ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/10 text-slate-100'
                    : 'border-slate-800 bg-[#131B24] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className="text-xs font-semibold whitespace-nowrap">{title}</span>
                <span className="tabular-nums text-[11px] text-slate-400">
                  {minEl.toLocaleString()}–{maxEl.toLocaleString()}m · {corridor.state}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
