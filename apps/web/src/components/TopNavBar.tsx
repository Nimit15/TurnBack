'use client';

import type { CorridorDefinition, PlaceSuggestion } from '@turnback/contracts';
import { Check, Download, History, Mountain, Share2, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { UI_COPY } from '../lib/i18n';
import type { CorridorSummaryItem, CustomRouteState, DemoMode, Language } from '../lib/types';
import { RouteSearchBar } from './RouteSearchBar';

interface TopNavBarProps {
  corridors: readonly CorridorDefinition[];
  corridorSummaries: readonly CorridorSummaryItem[];
  selectedCorridorId: string;
  customRoute: CustomRouteState | null;
  demoMode: DemoMode;
  lang: Language;
  isOffline: boolean;
  isPlanning: boolean;
  canDownloadCard: boolean;
  onSelectCorridor: (id: string) => void;
  onSelectMode: (mode: DemoMode) => void;
  onToggleLang: (lang: Language) => void;
  onPlanCustomRoute: (origin: PlaceSuggestion, destination: PlaceSuggestion) => Promise<void>;
  onDownloadCard: () => void;
}

export function TopNavBar({
  corridors,
  corridorSummaries,
  selectedCorridorId,
  customRoute,
  demoMode,
  lang,
  isOffline,
  isPlanning,
  canDownloadCard,
  onSelectCorridor,
  onSelectMode,
  onToggleLang,
  onPlanCustomRoute,
  onDownloadCard,
}: TopNavBarProps) {
  const copy = UI_COPY[lang];
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const isReplay = demoMode === 'dec6_replay';

  return (
    <header className="sticky top-0 z-40 border-b border-[#111418]/12 bg-[#F4F2EC]">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:flex-nowrap sm:px-5 lg:h-[58px] lg:py-0">
        <a
          href="/"
          translate="no"
          className="flex shrink-0 items-center gap-2 text-[#111418] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded border border-[#111418]/18 bg-[#FAF9F5]">
            <Mountain className="h-4 w-4 text-[#111418]" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span
            className="text-[24px] leading-none tracking-[-0.02em]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            TurnBack
          </span>
        </a>

        <div className="order-3 w-full sm:order-2 sm:flex sm:flex-1 sm:justify-center sm:px-3">
          <RouteSearchBar
            corridors={corridors}
            corridorSummaries={corridorSummaries}
            selectedCorridorId={selectedCorridorId}
            isCustomActive={Boolean(customRoute)}
            customOriginName={customRoute?.origin.name}
            customDestName={customRoute?.destination.name}
            lang={lang}
            isPlanning={isPlanning}
            onSelectCorridor={onSelectCorridor}
            onSelectDec6Replay={() => onSelectMode('dec6_replay')}
            onPlanCustomRoute={onPlanCustomRoute}
          />
        </div>

        <nav
          aria-label="Global actions"
          className="order-2 flex shrink-0 items-center gap-1.5 sm:order-3"
        >
          {isOffline ? (
            <span className="inline-flex items-center gap-1 rounded border border-[#B45309]/35 bg-[#FCF3E6] px-2 py-1 text-[11px] font-medium text-[#9A4A06]">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              <span className="hidden xl:inline">Offline</span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => onSelectMode(isReplay ? 'live' : 'dec6_replay')}
            aria-label={
              isReplay ? (lang === 'hi' ? 'लाइव देखें' : 'Exit Replay') : copy.modes.dec6_replay
            }
            title={
              isReplay
                ? lang === 'hi'
                  ? 'लाइव मौसम पर लौटें'
                  : 'Return to live weather'
                : copy.modes.dec6_replay
            }
            className={`hidden h-8 items-center gap-1 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none md:inline-flex ${
              isReplay
                ? 'border-[#B45309]/50 bg-[#FCF3E6] text-[#7C3A05]'
                : 'border-[#111418]/14 bg-[#FAF9F5] text-[#474D54] hover:border-[#111418]/30 hover:text-[#111418]'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isReplay ? (lang === 'hi' ? 'लाइव देखें' : 'Exit Replay') : copy.modesShort.dec6_replay}
            </span>
          </button>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex h-8 items-center overflow-hidden rounded border border-[#111418]/14 bg-[#FAF9F5]"
          >
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              aria-pressed={lang === 'en'}
              className={`h-full px-2 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                lang === 'en'
                  ? 'bg-[#111418] text-[#FAF9F5]'
                  : 'text-[#474D54] hover:text-[#111418]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('hi')}
              aria-pressed={lang === 'hi'}
              className={`h-full px-2 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                lang === 'hi'
                  ? 'bg-[#111418] text-[#FAF9F5]'
                  : 'text-[#474D54] hover:text-[#111418]'
              }`}
            >
              हिं
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            aria-label={copied ? copy.linkCopied : copy.copyLink}
            title={copied ? copy.linkCopied : copy.copyLink}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#111418]/14 bg-[#FAF9F5] px-2 text-xs font-medium text-[#474D54] transition-colors hover:border-[#111418]/30 hover:text-[#111418] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            ) : (
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">
              {copied ? copy.linkCopied : lang === 'hi' ? 'शेयर' : 'Share'}
            </span>
          </button>

          <button
            type="button"
            disabled={!canDownloadCard}
            onClick={onDownloadCard}
            aria-label={copy.downloadCard}
            title={copy.downloadCard}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#111418]/14 bg-[#FAF9F5] px-2 text-xs font-medium text-[#111418] transition-colors hover:border-[#111418]/35 focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">{copy.offlineCardShort}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
