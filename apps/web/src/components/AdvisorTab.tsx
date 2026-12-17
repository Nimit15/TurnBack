'use client';

import type { VehicleClass } from '@turnback/contracts';
import { Bot, CheckCircle2, Cpu, ShieldAlert, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { requestAdvisor } from '../lib/apiClient';
import { UI_COPY } from '../lib/i18n';
import type { AdvisorMode, AdvisorResult, CedarAuditEntry, DemoMode, Language } from '../lib/types';
import { CedarPolicyCards } from './CedarPolicyCards';

interface AdvisorTabProps {
  corridorId: string;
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

const QUICK_PROMPTS: Record<Language, readonly string[]> = {
  en: [
    'Can I drive my 2WD hatchback to Sissu at 4 PM?',
    'Where is the safest snow stop for my car?',
    'Why is black ice peaking after sunset?',
  ],
  hi: [
    'क्या मैं शाम 4 बजे अपनी 2WD कार से सिस्सू जा सकता हूँ?',
    'मेरी कार के लिए सबसे सुरक्षित स्नो स्टॉप कौन सा है?',
    'सूर्यास्त के बाद ब्लैक-आइस जोखिम क्यों बढ़ता है?',
  ],
};

export function AdvisorTab({
  corridorId,
  vehicle,
  snowChains,
  departHourIst,
  mode,
  lang,
  onTelemetry,
}: AdvisorTabProps) {
  const copy = UI_COPY[lang];
  const prompts = QUICK_PROMPTS[lang];
  const [question, setQuestion] = useState<string>(prompts[0]!);
  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<AdvisorResult | null>(null);

  const ask = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await requestAdvisor({
        corridorId,
        vehicle,
        snowChains,
        departHourIst,
        question: trimmed,
        mode,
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
      onTelemetry(`POST /corridors/${corridorId}/advise`, res.latencyMs, auditPayload);
    } finally {
      setLoading(false);
    }
  };

  const data = lastResult?.data;
  const errPayload = lastResult?.error;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
          <Cpu className="h-3.5 w-3.5 text-sky-300" />
          AWS Strands Agents SDK v1.29
        </span>
        <span className="font-mono text-emerald-300">Cedar Guardrail · Fail-Closed</span>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-400">
          {lang === 'hi' ? 'त्वरित प्रश्न' : 'Quick Prompts'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {prompts.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setQuestion(chip);
                void ask(chip);
              }}
              className="rounded-md border border-white/[0.08] bg-[#090B0E] px-2.5 py-1 text-left text-[11px] text-slate-300 transition hover:border-sky-400/50 hover:text-sky-200"
            >
              <Sparkles className="mr-1 inline h-3 w-3 text-sky-400" />
              {chip}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={copy.advisorInputPlaceholder}
          className="min-w-0 flex-1 rounded-md border border-white/[0.1] bg-[#090B0E] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
        >
          <Bot className="h-3.5 w-3.5" />
          {copy.advisorAskBtn}
        </button>
      </form>

      {data ? (
        <div className="space-y-2.5 rounded-lg border border-white/[0.1] bg-[#090B0E] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-mono rounded border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
              {data.advisorMode}
            </span>
            <span className="font-mono text-[10px] text-slate-400">{data.modelId}</span>
          </div>

          {data.notice ? (
            <div className="rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
              {data.notice}
            </div>
          ) : null}

          <p className="leading-relaxed text-slate-200">{data.advice}</p>

          <div className="font-mono tabular-nums rounded border border-white/[0.08] bg-[#0D1117] px-2.5 py-1.5 text-[11px] text-slate-200">
            Verdict: <strong>{data.referencedVerdict}</strong> · Turn-Back:{' '}
            <strong>
              {data.referencedTurnBackTimeIst
                ? `${data.referencedTurnBackTimeIst.slice(11, 16)} IST`
                : 'DO NOT PROCEED'}
            </strong>
          </div>

          {data.safeAlternative ? (
            <div className="flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                Safe Snow Point: <strong>{data.safeAlternative.checkpointName}</strong> (
                {data.safeAlternative.elevationM}m)
              </span>
            </div>
          ) : null}

          <CedarPolicyCards
            entries={data.cedarAudit}
            fallbackVehicle={vehicle}
            fallbackVerdict={data.referencedVerdict}
          />
        </div>
      ) : null}

      {errPayload ? (
        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>HTTP {lastResult?.statusCode} · Fail-Closed Safety Guardrail</span>
          </div>
          <p className="text-[11px] text-amber-100/90">{errPayload.message}</p>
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
