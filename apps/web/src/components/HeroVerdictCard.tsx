'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { AlertTriangle, CheckCircle2, Database, Download, ShieldAlert } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import { downloadPocketCard } from '../lib/pocketCard';
import type { EvaluateApiResponse, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface HeroVerdictCardProps {
  corridor: CorridorDefinition;
  evaluation: EvaluateApiResponse;
  lang: Language;
  hasOfflineCache: boolean;
}

export function HeroVerdictCard({
  corridor,
  evaluation,
  lang,
  hasOfflineCache,
}: HeroVerdictCardProps) {
  const copy = UI_COPY[lang];
  const style = VERDICT_STYLES[evaluation.verdict];
  const verdictLabel = lang === 'hi' ? evaluation.verdictLabelHi : evaluation.verdictLabelEn;
  const turnBackSummary =
    lang === 'hi' ? evaluation.turnBackSummaryHi : evaluation.turnBackSummaryEn;
  const turnBackDisplay = evaluation.turnBackTimeIst
    ? `${evaluation.turnBackTimeIst.slice(11, 16)} IST`
    : copy.doNotProceed;

  return (
    <section
      className={`rounded-xl border border-slate-800 bg-gradient-to-br ${style.glowBg} bg-[#131B24] p-4 sm:p-5`}
      aria-label="Corridor Safety Verdict"
    >
      {evaluation.isHistoricalReplay ? (
        <div
          className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200"
          role="status"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="rounded bg-amber-500/30 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-100">
            {copy.replayBannerTitle}
          </span>
          <span className="text-amber-200/90">{copy.replayBannerDetail}</span>
        </div>
      ) : null}

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {verdictLabel}
            </span>
            <span className="tabular-nums rounded-full border border-slate-700 bg-[#0B1117] px-2.5 py-1 text-xs font-medium text-slate-300">
              {copy.peakRiskLabel}: {evaluation.peakRiskScore}/100
            </span>
          </div>

          <div>
            <div className="text-xs font-medium tracking-wide text-slate-400 uppercase">
              {copy.turnBackHeading}
            </div>
            <div
              className="tabular-nums mt-0.5 text-3xl font-extrabold tracking-tight sm:text-4xl"
              style={{ color: style.accentHex }}
            >
              {turnBackDisplay}
            </div>
          </div>

          <p className="max-w-2xl text-sm text-slate-200">{turnBackSummary}</p>

          {evaluation.safeAlternative ? (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                {copy.safeAlternativePrefix}:{' '}
                <strong className="text-emerald-100">
                  {lang === 'hi'
                    ? (corridor.checkpoints.find(
                        (cp) => cp.id === evaluation.safeAlternative?.checkpointId,
                      )?.nameHi ?? evaluation.safeAlternative.checkpointName)
                    : evaluation.safeAlternative.checkpointName}{' '}
                  (<span className="tabular-nums">{evaluation.safeAlternative.elevationM}m</span>)
                </strong>
                {evaluation.safeAlternative.safeUntilIst ? (
                  <span className="tabular-nums">
                    {' '}
                    {copy.safeUntil} {evaluation.safeAlternative.safeUntilIst.slice(11, 16)} IST
                  </span>
                ) : null}
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col items-start gap-2.5 lg:items-end">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span className="tabular-nums inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1117] px-2 py-1">
              {copy.updatedAgo(evaluation.dataFreshness.ageMinutes)}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1117] px-2 py-1 font-mono text-sky-300">
              <Database className="h-3 w-3" />
              {evaluation.meta.storageBackend}
            </span>
            <span className="rounded-md border border-slate-800 bg-[#0B1117] px-2 py-1">
              Open-Meteo (CC BY 4.0)
            </span>
          </div>

          <button
            type="button"
            onClick={() => downloadPocketCard(corridor, evaluation, lang)}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Download className="h-4 w-4" />
            {copy.downloadCard}
          </button>

          {hasOfflineCache ? (
            <span className="text-[11px] text-emerald-400/90">● {copy.offlineReady}</span>
          ) : null}
        </div>
      </div>
    </section>
  );
}
