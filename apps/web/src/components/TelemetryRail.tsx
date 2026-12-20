'use client';

import type {
  CorridorDefinition,
  HourlyTimelineSlot,
  ReportType,
  VehicleClass,
} from '@turnback/contracts';
import { WifiOff } from 'lucide-react';
import { useState } from 'react';
import { SURFACE_HAZARD_LABELS, UI_COPY, VERDICT_SHORT_LABELS } from '../lib/i18n';
import type {
  AdvisorMode,
  CedarAuditEntry,
  CustomRouteState,
  DemoMode,
  EvaluateApiResponse,
  InspectorTelemetry,
  Language,
} from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';
import { AdvisorTab } from './AdvisorTab';
import { AwsInspectorTab } from './AwsInspectorTab';
import { FieldReportsTab } from './FieldReportsTab';

interface TelemetryRailProps {
  corridor: CorridorDefinition;
  customRoute: CustomRouteState | null;
  evaluation: EvaluateApiResponse;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  vehicle: VehicleClass;
  snowChains: boolean;
  mode: DemoMode;
  lang: Language;
  telemetry: InspectorTelemetry;
  lastIdempotencyKey: string | null;
  lastSubmitFeedback: string | null;
  isSubmittingReport: boolean;
  onLoadBarrierDemo: () => void;
  onSubmitReport: (input: {
    checkpointId: string;
    reportType: ReportType;
    note: string;
    idempotencyKey?: string;
  }) => Promise<void>;
  onAdvisorTelemetry: (
    endpoint: string,
    latencyMs: number,
    audit?: {
      cedarAudit: CedarAuditEntry[];
      advisorMode: AdvisorMode;
      engineLabel: string;
    },
  ) => void;
}

type RailTab = 'advisor' | 'reports' | 'aws';

export function TelemetryRail({
  corridor,
  customRoute,
  evaluation,
  activeSlot,
  selectedCheckpointId,
  vehicle,
  snowChains,
  mode,
  lang,
  telemetry,
  lastIdempotencyKey,
  lastSubmitFeedback,
  isSubmittingReport,
  onLoadBarrierDemo,
  onSubmitReport,
  onAdvisorTelemetry,
}: TelemetryRailProps) {
  const copy = UI_COPY[lang];
  const [activeTab, setActiveTab] = useState<RailTab>('advisor');

  const cp =
    corridor.checkpoints.find((c) => c.id === selectedCheckpointId) ?? corridor.checkpoints[0]!;
  const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
  const cpTel = evaluation.telemetryByCheckpoint?.[cp.id]?.find(
    (t) => t.timeIst === activeSlot.timeIst,
  );
  const style = VERDICT_STYLES[cpEval?.verdict ?? 'GO'];

  const tabs: Array<{ id: RailTab; label: string }> = [
    { id: 'advisor', label: lang === 'hi' ? 'सलाहकार' : 'Ask Advisor' },
    {
      id: 'reports',
      label:
        lang === 'hi'
          ? `सड़क रिपोर्ट (${evaluation.activeReports.length})`
          : `Road Reports${evaluation.activeReports.length ? ` (${evaluation.activeReports.length})` : ''}`,
    },
    { id: 'aws', label: lang === 'hi' ? 'सुरक्षा व AWS' : 'Safety & AWS' },
  ];

  const metrics: Array<{ label: string; value: string; mono?: boolean; tone?: string }> = [
    {
      label: copy.tempLabel,
      value: cpTel ? `${cpTel.temperature2m.toFixed(1)}°C` : '—',
      mono: true,
    },
    {
      label: copy.soilTempLabel,
      value: cpTel ? `${cpTel.soilTemperature0cm.toFixed(1)}°C` : '—',
      mono: true,
      tone: cpTel && cpTel.soilTemperature0cm <= 0 ? 'text-[#0369A1]' : undefined,
    },
    {
      label: copy.snowfallLabel,
      value: cpTel ? `${cpTel.snowfallCm.toFixed(1)} cm` : '—',
      mono: true,
    },
    {
      label: copy.visibilityLabel,
      value: cpTel ? `${(cpTel.visibilityM / 1000).toFixed(1)} km` : '—',
      mono: true,
    },
    {
      label: copy.hazardLabel,
      value: cpEval ? SURFACE_HAZARD_LABELS[cpEval.surfaceHazard] : '—',
    },
    {
      label: copy.riskScoreLabel,
      value: cpEval ? `${cpEval.riskScore} / 100` : '—',
      mono: true,
      tone: style.badgeText,
    },
  ];

  return (
    <aside
      aria-label="Checkpoint telemetry and safety advisor"
      className="flex h-full min-h-0 flex-col border-t border-[#111418]/12 bg-[#FAF9F5] lg:border-t-0 lg:border-l"
    >
      <div className="border-b border-[#111418]/12 px-4 py-3 sm:px-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate text-[15px] font-semibold text-[#111418]">
                {lang === 'hi' ? cp.nameHi : cp.name}
              </h2>
              <span className="font-mono text-xs text-[#5A6068] tabular-nums">
                {cp.elevationM.toLocaleString()}m
              </span>
              {!cp.hasMobileNetwork ? (
                <span className="inline-flex items-center gap-1 rounded border border-[#B45309]/35 bg-[#FCF3E6] px-1.5 py-0.5 text-[10px] font-medium text-[#9A4A06]">
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                  {copy.noSignal}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-[#5A6068]">
              {activeSlot.timeIst.slice(11, 16)} IST · Shelter: {cp.shelterTown}
            </p>
          </div>
          <span
            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
          >
            {VERDICT_SHORT_LABELS[lang][cpEval?.verdict ?? 'GO']}
          </span>
        </div>

        <dl className="mt-3 grid grid-cols-3 border-t border-[#111418]/10 pt-2.5">
          {metrics.map((m, idx) => (
            <div
              key={m.label}
              className={`py-1.5 pr-2 ${idx % 3 !== 0 ? 'border-l border-[#111418]/10 pl-2.5' : ''} ${
                idx >= 3 ? 'border-t border-[#111418]/10' : ''
              }`}
            >
              <dt className="truncate text-[10px] text-[#5A6068]">{m.label}</dt>
              <dd
                className={`mt-0.5 truncate text-[12px] font-semibold ${m.mono ? 'font-mono tabular-nums' : ''} ${
                  m.tone ?? 'text-[#111418]'
                }`}
              >
                {m.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div
        role="tablist"
        aria-label="Field panel tabs"
        className="flex border-b border-[#111418]/12 px-4 sm:px-5"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px border-b-2 px-2.5 py-2.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                active
                  ? 'border-[#111418] text-[#111418]'
                  : 'border-transparent text-[#5A6068] hover:text-[#111418]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5">
        {activeTab === 'advisor' ? (
          <AdvisorTab
            corridor={corridor}
            evaluation={evaluation}
            isCustomRoute={Boolean(customRoute)}
            vehicle={vehicle}
            snowChains={snowChains}
            departHourIst={evaluation.departHourIst}
            mode={mode}
            lang={lang}
            onTelemetry={onAdvisorTelemetry}
          />
        ) : activeTab === 'reports' ? (
          <FieldReportsTab
            corridor={corridor}
            reports={evaluation.activeReports}
            isCustomRoute={Boolean(customRoute)}
            demoMode={mode}
            lang={lang}
            lastIdempotencyKey={lastIdempotencyKey}
            lastSubmitFeedback={lastSubmitFeedback}
            isSubmitting={isSubmittingReport}
            onLoadBarrierDemo={onLoadBarrierDemo}
            onSubmitReport={onSubmitReport}
          />
        ) : (
          <AwsInspectorTab telemetry={telemetry} customRoute={customRoute} />
        )}
      </div>
    </aside>
  );
}
