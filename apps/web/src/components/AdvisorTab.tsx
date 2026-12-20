'use client';

import type { CorridorDefinition, EvaluationResult, VehicleClass } from '@turnback/contracts';
import { ArrowUpRight, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { requestAdvisor } from '../lib/apiClient';
import { UI_COPY } from '../lib/i18n';
import type { AdvisorMode, AdvisorResult, CedarAuditEntry, DemoMode, Language } from '../lib/types';
import { CedarPolicyCards } from './CedarPolicyCards';

interface AdvisorTabProps {
  corridor: CorridorDefinition;
  evaluation: EvaluationResult;
  isCustomRoute: boolean;
  vehicle: VehicleClass;
  snowChains: boolean;
  departHourIst: string;
  mode: DemoMode;
  lang: Language;
  onTelemetry: (
    endpoint: string,
    latencyMs: number,
    audit?: {
      cedarAudit: CedarAuditEntry[];
      advisorMode: AdvisorMode;
      engineLabel: string;
    },
  ) => void;
}

export function AdvisorTab({
  corridor,
  evaluation,
  isCustomRoute,
  vehicle,
  snowChains,
  departHourIst,
  mode,
  lang,
  onTelemetry,
}: AdvisorTabProps) {
  const copy = UI_COPY[lang];
  const destName = corridor.checkpoints[corridor.checkpoints.length - 1]?.name ?? 'the pass';

  const prompts = useMemo<readonly string[]>(() => {
    const vehicleText =
      vehicle === '2WD_HATCH' ? '2WD hatchback' : vehicle === '2WD_SUV' ? '2WD SUV' : '4×4';
    return lang === 'hi'
      ? [
          `क्या मैं शाम 4 बजे अपनी ${vehicleText} से ${destName} जा सकता हूँ?`,
          'मेरी कार के लिए सबसे सुरक्षित स्नो स्टॉप कौन सा है?',
          'सूर्यास्त के बाद ब्लैक-आइस जोखिम क्यों बढ़ता है?',
        ]
      : [
          `Can I drive my ${vehicleText} to ${destName} at 4 PM?`,
          'Where is the safest stop before ice forms?',
          'Do I need snow chains on this route?',
        ];
  }, [lang, vehicle, destName]);

  const [question, setQuestion] = useState<string>(prompts[0]!);
  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<AdvisorResult | null>(null);

  useEffect(() => {
    setQuestion(prompts[0]!);
    setLastResult(null);
  }, [corridor.id, prompts]);

  const ask = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await requestAdvisor({
        corridorId: corridor.id,
        vehicle,
        snowChains,
        departHourIst,
        question: trimmed,
        mode,
        ...(isCustomRoute ? { customPayload: { corridor, evaluation } } : {}),
      });
      setLastResult(res);
      const auditPayload =
        res.ok && res.data
          ? {
              cedarAudit: res.data.cedarAudit,
              advisorMode: res.data.advisorMode,
              engineLabel: res.data.engineLabel,
            }
          : res.error
            ? {
                cedarAudit: res.error.cedarAuditTrace,
                advisorMode: res.error.advisorMode ?? ('CEDAR_POLICY_ONLY' as const),
                engineLabel: 'AWS Strands + Cedar (Fail-Closed 503)',
              }
            : undefined;
      onTelemetry(
        isCustomRoute ? 'POST /routes/advise' : `POST /corridors/${corridor.id}/advise`,
        res.latencyMs,
        auditPayload,
      );
    } finally {
      setLoading(false);
    }
  };

  const data = lastResult?.data;
  const errPayload = lastResult?.error;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5A6068]">
        <span className="font-medium text-[#111418]">Policy-Checked Safety Advisor</span>
        <span className="font-mono text-[10px] text-[#0369A1]">Cedar Gate · Fail-Closed</span>
      </div>

      <div className="space-y-1.5">
        {prompts.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => {
              setQuestion(chip);
              void ask(chip);
            }}
            className="flex w-full items-center justify-between gap-2 rounded border border-[#111418]/12 bg-[#F4F2EC] px-2.5 py-1.5 text-left text-[11.5px] text-[#111418] transition-colors hover:border-[#111418]/30 hover:bg-[#ECE9E0] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none disabled:opacity-60"
          >
            <span className="min-w-0 truncate">{chip}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#5A6068]" aria-hidden="true" />
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-1.5"
      >
        <label htmlFor="advisor-question-input" className="sr-only">
          Ask safety advisor
        </label>
        <input
          id="advisor-question-input"
          name="question"
          type="text"
          autoComplete="off"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={copy.advisorInputPlaceholder}
          className="min-w-0 flex-1 rounded border border-[#111418]/18 bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#111418] placeholder:text-[#5A6068] focus-visible:border-[#0369A1] focus-visible:ring-2 focus-visible:ring-[#0369A1]/20 focus-visible:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 rounded bg-[#111418] px-3 py-1.5 text-xs font-semibold text-[#FAF9F5] transition-colors hover:bg-[#232931] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
          {copy.advisorAskBtn}
        </button>
      </form>

      {data ? (
        <div className="space-y-2.5 border-t border-[#111418]/12 pt-3 text-xs">
          <p className="leading-relaxed text-[#111418]">{data.advice}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-[#474D54] tabular-nums">
            <span>
              Verdict: <strong className="text-[#111418]">{data.referencedVerdict}</strong> ·
              Turn-Back:{' '}
              <strong className="text-[#111418]">
                {data.referencedTurnBackTimeIst
                  ? `${data.referencedTurnBackTimeIst.slice(11, 16)} IST`
                  : 'DO NOT PROCEED'}
              </strong>
            </span>
            <span>{data.advisorMode}</span>
          </div>

          {data.safeAlternative ? (
            <div className="flex items-center gap-1.5 rounded border border-[#15803D]/30 bg-[#EBF5EE] px-2.5 py-1.5 text-[11px] text-[#113A20]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
              <span>
                Safe Snow Point: <strong>{data.safeAlternative.checkpointName}</strong> (
                <span className="font-mono tabular-nums">
                  {data.safeAlternative.elevationM.toLocaleString()}m
                </span>
                )
              </span>
            </div>
          ) : null}

          <CedarPolicyCards
            entries={data.cedarAudit}
            fallbackVehicle={vehicle}
            fallbackVerdict={data.referencedVerdict}
          />

          {data.notice ? (
            <p className="text-[10.5px] leading-snug text-[#5A6068]">{data.notice}</p>
          ) : null}
        </div>
      ) : null}

      {errPayload ? (
        <div className="space-y-2 border-t border-[#B45309]/30 pt-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#9A4A06]">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>HTTP {lastResult?.statusCode} · Fail-Closed Safety Guardrail</span>
          </div>
          <p className="text-[11px] text-[#474D54]">{errPayload.message}</p>
          <CedarPolicyCards
            entries={errPayload.cedarAuditTrace}
            fallbackVehicle={vehicle}
            fallbackVerdict={errPayload.deterministicVerdict}
          />
        </div>
      ) : null}
    </div>
  );
}
