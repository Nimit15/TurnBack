'use client';

import { Activity, Cpu, Database, Lock, ShieldCheck } from 'lucide-react';
import type { InspectorTelemetry } from '../lib/types';
import { CedarPolicyCards } from './CedarPolicyCards';

interface AwsInspectorTabProps {
  telemetry: InspectorTelemetry;
}

const AWS_STACK_PILLS = [
  { label: 'AWS Strands Agents SDK', detail: 'v1.29.0 · Tool Hook' },
  { label: 'AWS Cedar Policy Engine', detail: 'v4.16 · Fail-Closed' },
  { label: 'Open-Meteo Elevation', detail: '22 Checkpoints · 10 Fields' },
  { label: 'AWS CDK IaC Verified', detail: 'ap-south-1 · DynamoDB' },
] as const;

export function AwsInspectorTab({ telemetry }: AwsInspectorTabProps) {
  const report = telemetry.lastReportAction;

  return (
    <div className="space-y-2.5 text-xs">
      <div className="grid grid-cols-2 gap-1.5">
        {AWS_STACK_PILLS.map((item) => (
          <div key={item.label} className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-sky-300">
              <Cpu className="h-3 w-3 shrink-0" />
              <span className="truncate">{item.label}</span>
            </div>
            <div className="font-mono mt-0.5 truncate text-[10px] text-slate-400">
              {item.detail}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Database className="h-3.5 w-3.5 text-sky-400" />
            Storage Backend
          </div>
          <div className="mt-1 font-mono text-xs font-bold text-sky-300">
            {telemetry.storageBackend}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            Last API Latency
          </div>
          <div className="font-mono tabular-nums mt-1 text-xs font-bold text-emerald-300">
            {telemetry.lastLatencyMs !== null ? `${telemetry.lastLatencyMs} ms` : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5">
        <div className="text-[11px] text-slate-400">Last Endpoint & Cache Age</div>
        <div className="mt-1 truncate font-mono text-[11px] text-slate-200">
          {telemetry.lastEndpoint}
        </div>
        <div className="font-mono tabular-nums mt-0.5 text-[11px] text-slate-400">
          Snapshot Cache Age:{' '}
          {telemetry.cacheAgeMinutes !== null ? `${telemetry.cacheAgeMinutes}m` : '—'}
        </div>
      </div>

      <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Lock className="h-3.5 w-3.5 text-amber-400" />
          Idempotency Guard (POST /reports)
        </div>
        {report ? (
          <div className="mt-1.5 space-y-1 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Outcome:</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono font-bold ${
                  report.outcome === '201 CREATED'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : report.outcome === '200 DUPLICATE_IGNORED'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-red-500/20 text-red-300'
                }`}
              >
                {report.outcome}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Idempotency-Key:</span>
              <span className="font-mono text-slate-200">{report.idempotencyKeyPreview}</span>
            </div>
            {report.reportId ? (
              <div className="flex items-center justify-between text-slate-400">
                <span>Report ID:</span>
                <span className="font-mono text-slate-300">{report.reportId.slice(0, 18)}</span>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">
            Submit a report or click &ldquo;Test Duplicate Retry&rdquo; to inspect idempotency.
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#090B0E] p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Live AWS Cedar Safety Gate
          </div>
          {telemetry.lastAdvisorMode ? (
            <span className="font-mono rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 text-[9px] text-sky-200">
              {telemetry.lastAdvisorMode}
            </span>
          ) : null}
        </div>
        {telemetry.lastAdvisorAudit.length > 0 ? (
          <CedarPolicyCards entries={telemetry.lastAdvisorAudit} />
        ) : (
          <p className="text-[11px] text-slate-400">
            Ask a question in the TurnBack Advisor tab to inspect live AWS Cedar FORBID/PERMIT
            policy evaluations.
          </p>
        )}
      </div>
    </div>
  );
}
