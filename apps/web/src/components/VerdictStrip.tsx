'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { ShieldAlert } from 'lucide-react';
import { UI_COPY, VERDICT_SHORT_LABELS } from '../lib/i18n';
import type { CustomRouteState, EvaluateApiResponse, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface VerdictStripProps {
  corridor: CorridorDefinition;
  evaluation: EvaluateApiResponse;
  customRoute: CustomRouteState | null;
  lang: Language;
}

export function VerdictStrip({ corridor, evaluation, customRoute, lang }: VerdictStripProps) {
  const copy = UI_COPY[lang];
  const style = VERDICT_STYLES[evaluation.verdict];

  const minEl = Math.min(...corridor.checkpoints.map((c) => c.elevationM));
  const maxEl = Math.max(...corridor.checkpoints.map((c) => c.elevationM));
  const totalKm =
    customRoute?.totalDistanceKm ??
    corridor.checkpoints[corridor.checkpoints.length - 1]?.distanceFromStartKm ??
    0;

  const turnBackText = evaluation.turnBackTimeIst
    ? `${evaluation.turnBackTimeIst.slice(11, 16)} IST`
    : copy.doNotProceed;
  const summary = lang === 'hi' ? evaluation.turnBackSummaryHi : evaluation.turnBackSummaryEn;
  const sourceLabel = customRoute
    ? customRoute.routingSource === 'OSRM'
      ? 'OSRM road geometry · Copernicus 90m DEM'
      : 'Mountain geodesic fallback · Copernicus 90m DEM'
    : 'Curated Himalayan pass · Open-Meteo';

  return (
    <section
      aria-label="Route verdict and turn-back clock"
      className="flex flex-col gap-2.5 border-b border-[#111418]/12 bg-[#F4F2EC] px-4 py-3 sm:flex-row sm:items-end sm:justify-between sm:px-5"
    >
      <div className="min-w-0 space-y-1">
        <h1
          className="text-balance text-[26px] leading-[1.08] tracking-[-0.02em] text-[#111418] sm:text-[32px]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {lang === 'hi' ? corridor.nameHi : corridor.name}
        </h1>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#5A6068]">
          <span className="font-mono tabular-nums">
            {minEl.toLocaleString()}m → {maxEl.toLocaleString()}m
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {totalKm.toFixed(totalKm >= 10 ? 0 : 1)} km
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {copy.updatedAgo(evaluation.dataFreshness.ageMinutes)} · {sourceLabel}
          </span>
        </div>
        <p className="max-w-[56ch] text-xs leading-snug text-[#474D54]">{summary}</p>
        {evaluation.safeAlternative ? (
          <p className="text-[11.5px] font-medium text-[#15803D]">
            {copy.safeAlternativePrefix}: {evaluation.safeAlternative.checkpointName} (
            <span className="font-mono tabular-nums">
              {evaluation.safeAlternative.elevationM.toLocaleString()}m
            </span>
            )
            {evaluation.safeAlternative.safeUntilIst
              ? ` ${copy.safeUntil} ${evaluation.safeAlternative.safeUntilIst.slice(11, 16)} IST`
              : ''}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-end sm:gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
        >
          {evaluation.verdict === 'DO_NOT_CROSS' ? (
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
          ) : null}
          {VERDICT_SHORT_LABELS[lang][evaluation.verdict]}
        </span>
        <div className="text-right">
          <div className="mb-0.5 text-[10.5px] leading-tight font-medium text-[#5A6068]">
            {copy.turnBackHeading}
          </div>
          <div
            className={`font-mono text-[26px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[30px] ${
              evaluation.turnBackTimeIst ? 'text-[#111418]' : style.badgeText
            }`}
          >
            {turnBackText}
          </div>
        </div>
      </div>
    </section>
  );
}
