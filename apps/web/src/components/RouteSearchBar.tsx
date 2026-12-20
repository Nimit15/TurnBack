'use client';

import type { CorridorDefinition, PlaceSuggestion } from '@turnback/contracts';
import { ArrowRight, Loader2, MapPin, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { searchPlacesApi } from '../lib/apiClient';
import type { CorridorSummaryItem, Language } from '../lib/types';
import { RouteSearchPopover } from './RouteSearchPopover';

interface RouteSearchBarProps {
  corridors: readonly CorridorDefinition[];
  corridorSummaries: readonly CorridorSummaryItem[];
  selectedCorridorId: string;
  isCustomActive: boolean;
  customOriginName?: string;
  customDestName?: string;
  lang: Language;
  isPlanning: boolean;
  onSelectCorridor: (id: string) => void;
  onSelectDec6Replay: () => void;
  onPlanCustomRoute: (origin: PlaceSuggestion, destination: PlaceSuggestion) => Promise<void>;
}

export function RouteSearchBar({
  corridors,
  corridorSummaries,
  selectedCorridorId,
  isCustomActive,
  customOriginName,
  customDestName,
  lang,
  isPlanning,
  onSelectCorridor,
  onSelectDec6Replay,
  onPlanCustomRoute,
}: RouteSearchBarProps) {
  const [originText, setOriginText] = useState(customOriginName ?? '');
  const [destText, setDestText] = useState(customDestName ?? '');
  const [originPlace, setOriginPlace] = useState<PlaceSuggestion | null>(null);
  const [destPlace, setDestPlace] = useState<PlaceSuggestion | null>(null);
  const [activeField, setActiveField] = useState<'origin' | 'dest' | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setActiveField(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveField(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const activeQuery =
    activeField === 'origin' ? originText : activeField === 'dest' ? destText : '';

  useEffect(() => {
    if (!activeField) return;
    const trimmed = activeQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchPlacesApi(trimmed)
        .then((rows) => {
          if (!cancelled) setSuggestions(rows);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeField, activeQuery]);

  const pickSuggestion = (place: PlaceSuggestion) => {
    setSearchError(null);
    if (activeField === 'origin') {
      setOriginPlace(place);
      setOriginText(place.name);
      setActiveField(destPlace ? null : 'dest');
    } else if (activeField === 'dest') {
      setDestPlace(place);
      setDestText(place.name);
      setActiveField(null);
    }
    setSuggestions([]);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    let from = originPlace;
    let to = destPlace;
    if (!from && originText.trim().length >= 2) {
      from = (await searchPlacesApi(originText.trim()))[0] ?? null;
      if (from) {
        setOriginPlace(from);
        setOriginText(from.name);
      }
    }
    if (!to && destText.trim().length >= 2) {
      to = (await searchPlacesApi(destText.trim()))[0] ?? null;
      if (to) {
        setDestPlace(to);
        setDestText(to.name);
      }
    }
    if (!from || !to) {
      setSearchError(
        lang === 'hi' ? 'प्रस्थान और गंतव्य स्थान चुनें' : 'Select both a start and destination place.',
      );
      setActiveField(!from ? 'origin' : 'dest');
      return;
    }
    setActiveField(null);
    await onPlanCustomRoute(from, to);
  };

  return (
    <div ref={wrapRef} className="relative w-full min-w-0 max-w-[540px]">
      <form
        onSubmit={(e) => void handleAnalyze(e)}
        className="flex h-9 items-center rounded-md border border-[#111418]/18 bg-[#FAF9F5] transition-colors focus-within:border-[#0369A1] focus-within:ring-2 focus-within:ring-[#0369A1]/15"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#5A6068]" aria-hidden="true" />
          <label htmlFor="route-origin-input" className="sr-only">
            {lang === 'hi' ? 'शुरुआती शहर' : 'Origin city'}
          </label>
          <input
            id="route-origin-input"
            name="origin"
            type="text"
            autoComplete="off"
            value={originText}
            onFocus={() => setActiveField('origin')}
            onChange={(e) => {
              setOriginText(e.target.value);
              setOriginPlace(null);
              setActiveField('origin');
            }}
            placeholder={
              isCustomActive && customOriginName
                ? customOriginName
                : lang === 'hi'
                  ? 'शुरुआती शहर…'
                  : 'Origin city…'
            }
            className="w-full min-w-0 bg-transparent text-xs font-medium text-[#111418] placeholder:text-[#5A6068] focus:outline-none"
          />
        </div>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#5A6068]" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5">
          <label htmlFor="route-dest-input" className="sr-only">
            {lang === 'hi' ? 'गंतव्य दर्रा' : 'Destination pass'}
          </label>
          <input
            id="route-dest-input"
            name="destination"
            type="text"
            autoComplete="off"
            value={destText}
            onFocus={() => setActiveField('dest')}
            onChange={(e) => {
              setDestText(e.target.value);
              setDestPlace(null);
              setActiveField('dest');
            }}
            placeholder={
              isCustomActive && customDestName
                ? customDestName
                : lang === 'hi'
                  ? 'गंतव्य दर्रा…'
                  : 'Destination pass…'
            }
            className="w-full min-w-0 bg-transparent text-xs font-medium text-[#111418] placeholder:text-[#5A6068] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isPlanning}
          aria-label="Analyze route"
          className="inline-flex h-full shrink-0 items-center gap-1 rounded-r-[5px] border-l border-[#111418]/12 bg-[#111418] px-3 text-xs font-semibold text-[#FAF9F5] transition-colors hover:bg-[#232931] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none disabled:opacity-60"
        >
          {isPlanning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{lang === 'hi' ? 'जाँचें' : 'Analyze'}</span>
        </button>
      </form>

      {activeField ? (
        <RouteSearchPopover
          activeQuery={activeQuery}
          searching={searching}
          searchError={searchError}
          suggestions={suggestions}
          corridors={corridors}
          corridorSummaries={corridorSummaries}
          selectedCorridorId={selectedCorridorId}
          isCustomActive={isCustomActive}
          lang={lang}
          onPickSuggestion={pickSuggestion}
          onSelectCorridor={(id) => {
            onSelectCorridor(id);
            setOriginText('');
            setDestText('');
            setOriginPlace(null);
            setDestPlace(null);
            setActiveField(null);
          }}
          onSelectDec6Replay={() => {
            onSelectDec6Replay();
            setActiveField(null);
          }}
        />
      ) : null}
    </div>
  );
}
