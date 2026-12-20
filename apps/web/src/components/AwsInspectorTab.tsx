'use client';

import { ShieldCheck } from 'lucide-react';
import type { CustomRouteState, InspectorTelemetry } from '../lib/types';
import { CedarPolicyCards } from './CedarPolicyCards';

interface AwsInspectorTabProps {
  telemetry: InspectorTelemetry;
  customRoute: CustomRouteState | null;
}

export function AwsInspectorTab({ telemetry, customRoute }: AwsInspectorTabProps) {
  const report = telemetry.lastReportAction;
  const routingLabel = customRoute
    ? customRoute.routingSource === 'OSRM'
      ? 'OSRM + Copernicus 90m DEM'
      : 'Geodesic Fallback + 90m DEM'
    : 'Curated Himalayan Pass';

  return (
    <div className="space-y-3 text-xs">
      <dl className="divide-y divide-[#111418]/10 border-b border-[#111418]/12 pb-1">
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">Safety Agent</dt>
          <dd className="font-mono text-[11px] font-medium text-[#111418]">
            AWS Strands SDK v1.29
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">Policy Engine</dt>
          <dd className="font-mono text-[11px] font-medium text-[#15803D]">AWS Cedar WASM v4.16</dd>
        </div>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">Routing &amp; DEM</dt>
          <dd className="font-mono text-[11px] font-medium text-[#111418]">{routingLabel}</dd>
        </div>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">Storage &amp; Latency</dt>
          <dd className="font-mono text-[11px] text-[#111418] tabular-nums">
            {telemetry.storageBackend} ·{' '}
            {telemetry.lastLatencyMs !== null ? `${telemetry.lastLatencyMs} ms` : '—'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">Last Endpoint</dt>
          <dd className="max-w-[220px] truncate font-mono text-[10.5px] text-[#474D54]">
            {telemetry.lastEndpoint}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <dt className="text-[#5A6068]">IaC Blueprint</dt>
          <dd className="font-mono text-[11px] text-[#111418]">AWS CDK · ap-south-1</dd>
        </div>
      </dl>

      <div className="space-y-1.5 border-b border-[#111418]/12 pb-3">
        <div className="text-[11px] font-semibold text-[#111418]">Idempotent Key Check</div>
        {report ? (
          <div className="space-y-1 font-mono text-[10.5px] text-[#474D54]">
            <div className="flex items-center justify-between">
              <span>Outcome</span>
              <span className="font-semibold text-[#111418]">{report.outcome}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Key</span>
              <span>{report.idempotencyKeyPreview}</span>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#5A6068]">
            Submit a road report and click &ldquo;Verify Duplicate Protection&rdquo; to inspect 201
            → 200 idempotent handling.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111418]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          Live AWS Cedar Audit Trace
        </div>
        {telemetry.lastAdvisorAudit.length > 0 ? (
          <CedarPolicyCards entries={telemetry.lastAdvisorAudit} />
        ) : (
          <p className="text-[11px] text-[#5A6068]">
            Ask a question in &ldquo;Ask Advisor&rdquo; to inspect live Cedar FORBID / PERMIT policy
            evaluations.
          </p>
        )}
      </div>
    </div>
  );
}
