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
            className={`rounded-lg border p-2.5 text-[11px] ${
              isDeny
                ? 'border-red-500/40 bg-red-500/10 shadow-[0_0_18px_-6px_rgba(239,68,68,0.45)]'
                : 'border-emerald-500/40 bg-emerald-500/10 shadow-[0_0_18px_-6px_rgba(16,185,129,0.4)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                  isDeny
                    ? 'border-red-400/50 bg-red-500/20 text-red-200'
                    : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                }`}
              >
                {isDeny ? (
                  <ShieldAlert className="h-3 w-3 text-red-300" />
                ) : (
                  <ShieldCheck className="h-3 w-3 text-emerald-300" />
                )}
                {isDeny ? 'AWS Cedar · FORBID' : 'AWS Cedar · PERMIT'}
              </span>
              {entry.policyId ? (
                <span className="font-mono rounded border border-white/[0.12] bg-[#090B0E]/80 px-1.5 py-0.5 text-[10px] text-slate-200">
                  @{entry.policyId}
                </span>
              ) : null}
            </div>

            <div className="mt-1.5 font-mono text-[10px] leading-relaxed text-slate-300">
              Principal: <span className="text-sky-300">Vehicle::&quot;{vehicle}&quot;</span> ·
              Action: <span className="text-amber-200">Action::&quot;{entry.action}&quot;</span> ·
              Resource: <span className="text-slate-100">Verdict::&quot;{verdict}&quot;</span>
            </div>

            <p className="mt-1 text-[11px] leading-snug text-slate-200/90">{entry.reason}</p>
          </div>
        );
      })}
    </div>
  );
}
