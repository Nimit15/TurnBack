'use client';

import type { Verdict } from '@turnback/contracts';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import type { CedarAuditEntry } from '../lib/types';

interface CedarPolicyCardsProps {
  entries: readonly CedarAuditEntry[];
  fallbackVehicle?: string;
  fallbackVerdict?: Verdict;
}

export function CedarPolicyCards({
  entries,
  fallbackVehicle = '2WD_HATCH',
  fallbackVerdict = 'CAUTION',
}: CedarPolicyCardsProps) {
  if (entries.length === 0) return null;

  return (
    <div className="space-y-2">
      {entries.map((entry, idx) => {
        const isDeny = entry.decision === 'DENY';
        const vehicle = entry.principalVehicle ?? fallbackVehicle;
        const verdict = entry.corridorVerdict ?? fallbackVerdict;

        return (
          <div
            key={`${entry.action}-${entry.policyId ?? idx}`}
            className={`rounded-md border p-2.5 text-[11px] ${
              isDeny
                ? 'border-[#B91C1C]/35 bg-[#FDECEC]/85 text-[#4C1212]'
                : 'border-[#15803D]/30 bg-[#EBF5EE]/85 text-[#113A20]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-bold tracking-tight ${
                  isDeny ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {isDeny ? (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {isDeny ? 'AWS Cedar · FORBID' : 'AWS Cedar · PERMIT'}
              </span>
              {entry.policyId ? (
                <span className="rounded border border-[#111418]/15 bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[10px] text-[#111418]">
                  @{entry.policyId}
                </span>
              ) : null}
            </div>

            <div className="mt-1.5 font-mono text-[10px] leading-relaxed text-[#474D54]">
              Principal: <span className="text-[#0369A1]">Vehicle::&quot;{vehicle}&quot;</span> ·
              Action: <span className="text-[#111418]">Action::&quot;{entry.action}&quot;</span> ·
              Resource: <span className="text-[#111418]">Verdict::&quot;{verdict}&quot;</span>
            </div>

            <p className="mt-1 text-[11px] leading-snug text-[#111418]/90">{entry.reason}</p>
          </div>
        );
      })}
    </div>
  );
}
