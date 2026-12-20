'use client';

import type { CorridorDefinition, PlaceSuggestion } from '@turnback/contracts';
import { History, Loader2, Mountain } from 'lucide-react';
import type { CorridorSummaryItem, Language } from '../lib/types';

interface RouteSearchPopoverProps {
  activeQuery: string;
  searching: boolean;
  searchError: string | null;
  suggestions: readonly PlaceSuggestion[];
  corridors: readonly CorridorDefinition[];
  corridorSummaries: readonly CorridorSummaryItem[];
  selectedCorridorId: string;
  isCustomActive: boolean;
  lang: Language;
  onPickSuggestion: (place: PlaceSuggestion) => void;
  onSelectCorridor: (id: string) => void;
  onSelectDec6Replay: () => void;
}

export function RouteSearchPopover({
  activeQuery,
  searching,
  searchError,
  suggestions,
  corridors,
  corridorSummaries,
  selectedCorridorId,
  isCustomActive,
  lang,
  onPickSuggestion,
  onSelectCorridor,
  onSelectDec6Replay,
}: RouteSearchPopoverProps) {
  return (
    <div
      role="listbox"
      aria-label="Place suggestions and iconic mountain passes"
      className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-md border border-[#111418]/15 bg-[#FAF9F5] shadow-[0_14px_32px_-10px_rgba(17,20,24,0.18)]"
    >
      {searchError ? (
        <div className="border-b border-[#B91C1C]/20 bg-[#FDECEC] px-3 py-1.5 text-[11px] text-[#B91C1C]">
          {searchError}
        </div>
      ) : null}

      {activeQuery.trim().length >= 2 ? (
        <div className="border-b border-[#111418]/10 p-1.5">
          {searching ? (
            <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-[#5A6068]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{lang === 'hi' ? 'स्थान खोज रहे हैं…' : 'Searching places…'}</span>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-[#5A6068]">
              No matches for &ldquo;{activeQuery.trim()}&rdquo;
            </div>
          ) : (
            suggestions.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => onPickSuggestion(place)}
                className="flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left transition-colors hover:bg-[#ECE9E0] focus-visible:bg-[#ECE9E0] focus-visible:outline-none"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#111418]">{place.name}</div>
                  <div className="truncate text-[11px] text-[#5A6068]">
                    {[place.admin1, place.country].filter(Boolean).join(', ')}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#474D54] tabular-nums">
                  {place.elevationM.toLocaleString()}m
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}

      <div className="p-1.5">
        <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#5A6068] uppercase">
          {lang === 'hi' ? 'प्रमुख हिमालयी दर्रे' : 'Iconic Winter Passes'}
        </div>
        <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
          {corridors.map((c) => {
            const maxEl = Math.max(...c.checkpoints.map((cp) => cp.elevationM));
            const summary = corridorSummaries.find((s) => s.id === c.id)?.liveSummary;
            const active = !isCustomActive && c.id === selectedCorridorId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCorridor(c.id)}
                className={`flex items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left transition-colors hover:bg-[#ECE9E0] focus-visible:bg-[#ECE9E0] focus-visible:outline-none ${
                  active ? 'bg-[#ECE9E0] font-semibold' : ''
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-[#111418]">
                  <Mountain className="h-3 w-3 shrink-0 text-[#5A6068]" aria-hidden="true" />
                  <span className="truncate">{lang === 'hi' ? c.nameHi : c.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-[#5A6068] tabular-nums">
                  {summary ? `${summary.peakRiskScore}` : `${maxEl}m`}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onSelectDec6Replay}
          className="mt-1 flex w-full items-center justify-between rounded border border-[#B45309]/25 bg-[#FCF3E6]/80 px-2.5 py-1.5 text-left text-xs font-medium text-[#7C3A05] transition-colors hover:bg-[#FCF3E6] focus-visible:ring-2 focus-visible:ring-[#B45309] focus-visible:outline-none"
        >
          <span className="inline-flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {lang === 'hi'
              ? '6 दिसंबर 2026 अटल टनल ब्लैक-आइस केस स्टडी'
              : 'Case Study: Dec 6, 2026 Atal Tunnel Black-Ice Replay'}
          </span>
          <span className="font-mono text-[10px]">12:15 IST</span>
        </button>
      </div>
    </div>
  );
}
