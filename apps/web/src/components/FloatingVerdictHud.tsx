'use client';

import type { CorridorDefinition } from '@turnback/contracts';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { EvaluateApiResponse, Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface FloatingVerdictHudProps {
  corridor: CorridorDefinition;
  evaluation: EvaluateApiResponse;
  lang: Language;
  className?: string;
}

export function FloatingVerdictHud({
  corridor,
  evaluation,
  lang,
  className = '',
}: FloatingVerdictHudProps) {
  const copy = UI_COPY[lang];
  const style = VERDICT_STYLES[evaluation.verdict];
  const verdictLabel = lang === 'hi' ? evaluation.verdictLabelHi : evaluation.verdictLabelEn;
  const turnBackSummary =
    lang === 'hi' ? evaluation.turnBackSummaryHi : evaluation.turnBackSummaryEn;
  const turnBackDisplay = evaluation.turnBackTimeIst
    ? `${evaluation.turnBackTimeIst.slice(11, 16)} IST`
    : copy.doNotProceed;

  return (
    <motion.section
      key={`${corridor.id}-${evaluation.verdict}-${turnBackDisplay}-${evaluation.isHistoricalReplay}`}
      initial={{ opacity: 0.75, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      aria-label="Corridor Safety Verdict"
      className={`rounded-xl border border-white/[0.08] bg-[#0B0F14]/75 p-3.5 backdrop-blur-md ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
        >
          <ShieldAlert className="h-3 w-3" />
          {verdictLabel}
        </span>
        <span className="font-mono tabular-nums rounded-full border border-white/[0.08] bg-black/30 px-2 py-0.5 text-[11px] text-slate-300">
          {evaluation.peakRiskScore}/100
        </span>
        {evaluation.isHistoricalReplay ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-200">
            <AlertTriangle className="h-3 w-3 text-amber-400" />
            {copy.replayBannerTitle}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline gap-2.5">
        <span className="text-[11px] font-medium text-slate-400">{copy.turnBackHeading}</span>
      </div>
      <div
        className="font-mono tabular-nums mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl"
        style={{ color: style.accentHex }}
      >
        {turnBackDisplay}
      </div>

      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
        {turnBackSummary}
      </p>

      {evaluation.safeAlternative ? (
        <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>
            {copy.safeAlternativePrefix}:{' '}
            <strong className="font-semibold text-emerald-100">
              {lang === 'hi'
                ? (corridor.checkpoints.find(
                    (cp) => cp.id === evaluation.safeAlternative?.checkpointId,
                  )?.nameHi ?? evaluation.safeAlternative.checkpointName)
                : evaluation.safeAlternative.checkpointName}{' '}
              <span className="font-mono tabular-nums">
                ({evaluation.safeAlternative.elevationM}m)
              </span>
            </strong>
            {evaluation.safeAlternative.safeUntilIst ? (
              <span className="font-mono tabular-nums">
                {' '}
                {copy.safeUntil} {evaluation.safeAlternative.safeUntilIst.slice(11, 16)} IST
              </span>
            ) : null}
          </span>
        </div>
      ) : null}
    </motion.section>
  );
}
