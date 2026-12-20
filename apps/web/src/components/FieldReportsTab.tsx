'use client';

import type { CorridorDefinition, DecayedFieldReport, ReportType } from '@turnback/contracts';
import { AlertCircle, CheckCircle2, RefreshCw, Send, Shield } from 'lucide-react';
import { useState } from 'react';
import { REPORT_TYPE_LABELS, UI_COPY } from '../lib/i18n';
import type { DemoMode, Language } from '../lib/types';

interface FieldReportsTabProps {
  corridor: CorridorDefinition;
  reports: readonly DecayedFieldReport[];
  isCustomRoute: boolean;
  demoMode: DemoMode;
  lang: Language;
  lastIdempotencyKey: string | null;
  lastSubmitFeedback: string | null;
  isSubmitting: boolean;
  onLoadBarrierDemo: () => void;
  onSubmitReport: (input: {
    checkpointId: string;
    reportType: ReportType;
    note: string;
    idempotencyKey?: string;
  }) => Promise<void>;
}

const REPORT_TYPES: readonly ReportType[] = [
  'POLICE_4X4_ONLY',
  'BLACK_ICE_SKID',
  'ROAD_BLOCKED',
  'ROAD_OPEN',
];

const FRESHNESS_BADGE: Record<DecayedFieldReport['freshness'], string> = {
  FRESH: 'border-[#15803D]/30 bg-[#EBF5EE] text-[#15803D]',
  AGING: 'border-[#B45309]/35 bg-[#FCF3E6] text-[#9A4A06]',
  STALE: 'border-[#111418]/18 bg-[#ECE9E0] text-[#5A6068]',
};

export function FieldReportsTab({
  corridor,
  reports,
  isCustomRoute,
  demoMode,
  lang,
  lastIdempotencyKey,
  lastSubmitFeedback,
  isSubmitting,
  onLoadBarrierDemo,
  onSubmitReport,
}: FieldReportsTabProps) {
  const copy = UI_COPY[lang];
  const [checkpointId, setCheckpointId] = useState(
    corridor.checkpoints[1]?.id ?? corridor.checkpoints[0]?.id ?? '',
  );
  const [reportType, setReportType] = useState<ReportType>('BLACK_ICE_SKID');
  const [note, setNote] = useState('');
  const [lastSubmittedPayload, setLastSubmittedPayload] = useState<{
    checkpointId: string;
    reportType: ReportType;
    note: string;
  } | null>(null);

  const effectiveCheckpointId = corridor.checkpoints.some((c) => c.id === checkpointId)
    ? checkpointId
    : (corridor.checkpoints[0]?.id ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCheckpointId) return;
    const payload = { checkpointId: effectiveCheckpointId, reportType, note };
    setLastSubmittedPayload(payload);
    await onSubmitReport(payload);
  };

  const handleDuplicateRetry = async () => {
    if (!lastIdempotencyKey || !lastSubmittedPayload) return;
    await onSubmitReport({ ...lastSubmittedPayload, idempotencyKey: lastIdempotencyKey });
  };

  const sortedReports = [...reports].sort((a, b) => a.ageMinutes - b.ageMinutes);

  return (
    <div className="space-y-3.5">
      <form onSubmit={handleSubmit} className="space-y-2.5 border-b border-[#111418]/12 pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="text-xs font-semibold text-[#111418]">{copy.reportFormTitle}</div>
          <button
            type="button"
            onClick={onLoadBarrierDemo}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
              demoMode === 'barrier_demo'
                ? 'border-[#B45309]/45 bg-[#FCF3E6] text-[#9A4A06]'
                : 'border-[#111418]/14 bg-[#F4F2EC] text-[#474D54] hover:border-[#111418]/30 hover:text-[#111418]'
            }`}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            {demoMode === 'barrier_demo' ? 'Sample Barrier Active' : 'Load Sample Police Barrier'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block text-[11px] font-medium text-[#5A6068]">
            <span>{copy.checkpointLabel}</span>
            <select
              value={effectiveCheckpointId}
              onChange={(e) => setCheckpointId(e.target.value)}
              className="mt-1 w-full rounded border border-[#111418]/18 bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#111418] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
            >
              {corridor.checkpoints.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {lang === 'hi' ? cp.nameHi : cp.name} ({cp.elevationM}m)
                </option>
              ))}
            </select>
          </label>

          <label className="block text-[11px] font-medium text-[#5A6068]">
            <span>{copy.reportTypeLabel}</span>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="mt-1 w-full rounded border border-[#111418]/18 bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#111418] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
            >
              {REPORT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {REPORT_TYPE_LABELS[lang][type]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <input
          type="text"
          name="note"
          autoComplete="off"
          aria-label="Optional condition note"
          value={note}
          maxLength={240}
          onChange={(e) => setNote(e.target.value)}
          placeholder={copy.notePlaceholder}
          className="w-full rounded border border-[#111418]/18 bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#111418] placeholder:text-[#5A6068] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={isSubmitting || isCustomRoute}
            className="inline-flex items-center gap-1.5 rounded bg-[#111418] px-3 py-1.5 text-xs font-semibold text-[#FAF9F5] transition-colors hover:bg-[#232931] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.submitReport}
          </button>

          {lastIdempotencyKey && lastSubmittedPayload && !isCustomRoute ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleDuplicateRetry}
              className="inline-flex items-center gap-1.5 rounded border border-[#B45309]/40 bg-[#FCF3E6] px-2.5 py-1.5 text-xs font-medium text-[#9A4A06] transition-colors hover:bg-[#FAE9CE] focus-visible:ring-2 focus-visible:ring-[#B45309] focus-visible:outline-none disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Verify Duplicate Protection
            </button>
          ) : null}
        </div>

        {isCustomRoute ? (
          <p className="rounded border border-[#111418]/12 bg-[#ECE9E0]/70 px-2.5 py-1.5 text-[11px] text-[#474D54]">
            Persistent road reports are enabled on the 5 curated Himalayan corridors. Switch via the
            route menu to log reports or test duplicate protection.
          </p>
        ) : null}

        {lastSubmitFeedback ? (
          <div
            aria-live="polite"
            className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 font-mono text-[10.5px] ${
              /^HTTP [45]/.test(lastSubmitFeedback)
                ? 'border-[#B91C1C]/35 bg-[#FDECEC] text-[#B91C1C]'
                : 'border-[#111418]/12 bg-[#F4F2EC] text-[#111418]'
            }`}
          >
            {/^HTTP [45]/.test(lastSubmitFeedback) ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
            )}
            <span className="min-w-0 break-words">{lastSubmitFeedback}</span>
          </div>
        ) : null}
      </form>

      <div className="divide-y divide-[#111418]/10">
        {sortedReports.length === 0 ? (
          <p className="py-5 text-center text-xs text-[#5A6068]">{copy.noReports}</p>
        ) : (
          sortedReports.map((rep) => {
            const cpName =
              corridor.checkpoints.find((c) => c.id === rep.checkpointId)?.name ?? rep.checkpointId;
            return (
              <article key={rep.reportId} className="py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-[#111418]">
                    {cpName} · {REPORT_TYPE_LABELS[lang][rep.reportType]}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${FRESHNESS_BADGE[rep.freshness]}`}
                  >
                    {rep.freshness} ({rep.ageMinutes}m)
                  </span>
                </div>
                {rep.note ? <p className="mt-1 text-[11.5px] text-[#474D54]">{rep.note}</p> : null}
                {rep.ignoredForSafetyClearance ? (
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-[#B45309]/35 bg-[#FCF3E6] px-2 py-0.5 text-[10.5px] font-medium text-[#9A4A06]">
                    <AlertCircle className="h-3 w-3" aria-hidden="true" />
                    {copy.ignoredForSafety}
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
