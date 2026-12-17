'use client';

import type { CorridorDefinition, DecayedFieldReport, ReportType } from '@turnback/contracts';
import { AlertCircle, CheckCircle, RefreshCw, Send } from 'lucide-react';
import { useState } from 'react';
import { REPORT_TYPE_LABELS, UI_COPY } from '../lib/i18n';
import type { Language } from '../lib/types';

interface FieldReportsTabProps {
  corridor: CorridorDefinition;
  reports: readonly DecayedFieldReport[];
  lang: Language;
  lastIdempotencyKey: string | null;
  lastSubmitFeedback: string | null;
  isSubmitting: boolean;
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
  FRESH: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  AGING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  STALE: 'border-slate-600 bg-slate-800 text-slate-400',
};

export function FieldReportsTab({
  corridor,
  reports,
  lang,
  lastIdempotencyKey,
  lastSubmitFeedback,
  isSubmitting,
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
    await onSubmitReport({
      ...lastSubmittedPayload,
      idempotencyKey: lastIdempotencyKey,
    });
  };

  const sortedReports = [...reports].sort((a, b) => a.ageMinutes - b.ageMinutes);

  return (
    <div className="space-y-3.5">
      <form
        onSubmit={handleSubmit}
        className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#090B0E] p-3"
      >
        <div className="text-xs font-semibold text-slate-200">{copy.reportFormTitle}</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block text-[11px] text-slate-400">
            <span>{copy.checkpointLabel}</span>
            <select
              value={effectiveCheckpointId}
              onChange={(e) => setCheckpointId(e.target.value)}
              className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0D1117] px-2 py-1.5 text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
            >
              {corridor.checkpoints.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {lang === 'hi' ? cp.nameHi : cp.name} ({cp.elevationM}m)
                </option>
              ))}
            </select>
          </label>

          <label className="block text-[11px] text-slate-400">
            <span>{copy.reportTypeLabel}</span>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0D1117] px-2 py-1.5 text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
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
          value={note}
          maxLength={240}
          onChange={(e) => setNote(e.target.value)}
          placeholder={copy.notePlaceholder}
          className="w-full rounded-md border border-white/[0.1] bg-[#0D1117] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {copy.submitReport}
          </button>

          {lastIdempotencyKey && lastSubmittedPayload ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleDuplicateRetry}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {copy.retryDuplicate}
            </button>
          ) : null}
        </div>

        {lastSubmitFeedback ? (
          <div className="flex items-center gap-1.5 rounded border border-white/[0.08] bg-[#0D1117] px-2.5 py-1.5 font-mono text-[11px] text-slate-200">
            <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{lastSubmitFeedback}</span>
          </div>
        ) : null}
      </form>

      <div className="space-y-2">
        {sortedReports.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/[0.08] p-4 text-center text-xs text-slate-500">
            {copy.noReports}
          </p>
        ) : (
          sortedReports.map((rep) => {
            const cpName =
              corridor.checkpoints.find((c) => c.id === rep.checkpointId)?.name ?? rep.checkpointId;
            return (
              <div
                key={rep.reportId}
                className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-slate-100">
                    {cpName} · {REPORT_TYPE_LABELS[lang][rep.reportType]}
                  </span>
                  <span
                    className={`font-mono tabular-nums rounded-full border px-2 py-0.5 text-[10px] font-bold ${FRESHNESS_BADGE[rep.freshness]}`}
                  >
                    {rep.freshness} ({rep.ageMinutes}m)
                  </span>
                </div>
                {rep.note ? <p className="mt-1 text-[11px] text-slate-400">{rep.note}</p> : null}
                {rep.ignoredForSafetyClearance ? (
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    <AlertCircle className="h-3 w-3 text-amber-400" />
                    {copy.ignoredForSafety}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
