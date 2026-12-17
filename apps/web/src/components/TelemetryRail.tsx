'use client';

import type {
  CorridorDefinition,
  HourlyTimelineSlot,
  ReportType,
  VehicleClass,
} from '@turnback/contracts';
import { motion } from 'framer-motion';
import { Radio, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { SURFACE_HAZARD_LABELS, UI_COPY, VERDICT_SHORT_LABELS } from '../lib/i18n';
import type {
  AdvisorMode,
  CedarAuditEntry,
  DemoMode,
  EvaluateApiResponse,
  InspectorTelemetry,
  Language,
} from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';
import { AdvisorTab } from './AdvisorTab';
import { AwsInspectorTab } from './AwsInspectorTab';
import { FieldReportsTab } from './FieldReportsTab';

type InspectorTabKey = 'reports' | 'advisor' | 'inspector';

interface TelemetryRailProps {
  corridor: CorridorDefinition;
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

export function TelemetryRail({
  corridor,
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
  onSubmitReport,
  onAdvisorTelemetry,
}: TelemetryRailProps) {
  const copy = UI_COPY[lang];
  const [activeTab, setActiveTab] = useState<InspectorTabKey>('reports');

  const selectedCp =
    corridor.checkpoints.find((c) => c.id === selectedCheckpointId) ??
    corridor.checkpoints[corridor.checkpoints.length - 1]!;
  const selectedEval = activeSlot.checkpoints.find((c) => c.checkpointId === selectedCp.id);
  const selectedTelemetry = evaluation.telemetryByCheckpoint?.[selectedCp.id]?.find(
    (t) => t.timeIst === activeSlot.timeIst,
  );
  const selectedStyle = VERDICT_STYLES[selectedEval?.verdict ?? 'GO'];

  return (
    <aside className="flex flex-col border-t border-white/[0.08] bg-[#0D1117] lg:h-full lg:min-h-0 lg:overflow-hidden lg:border-t-0 lg:border-l">
      <div className="border-b border-white/[0.08] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-100">
              {lang === 'hi' ? selectedCp.nameHi : selectedCp.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono tabular-nums text-slate-300">
                {selectedCp.elevationM.toLocaleString()}m · {selectedCp.distanceFromStartKm} km
              </span>
              {selectedCp.hasMobileNetwork ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Radio className="h-3 w-3" />
                  Signal OK
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <WifiOff className="h-3 w-3" />
                  {copy.noSignal} ({selectedCp.shelterTown})
                </span>
              )}
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${selectedStyle.badgeBg} ${selectedStyle.badgeText} ${selectedStyle.badgeBorder}`}
          >
            {VERDICT_SHORT_LABELS[lang][selectedEval?.verdict ?? 'GO']}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08]">
          <StatCell
            label={copy.tempLabel}
            value={selectedTelemetry ? `${selectedTelemetry.temperature2m.toFixed(1)}°C` : '—'}
          />
          <StatCell
            label={copy.soilTempLabel}
            value={selectedTelemetry ? `${selectedTelemetry.soilTemperature0cm.toFixed(1)}°C` : '—'}
          />
          <StatCell
            label={copy.snowfallLabel}
            value={selectedTelemetry ? `${selectedTelemetry.snowfallCm.toFixed(2)} cm` : '—'}
          />
          <StatCell
            label={copy.visibilityLabel}
            value={
              selectedTelemetry ? `${(selectedTelemetry.visibilityM / 1000).toFixed(1)} km` : '—'
            }
          />
          <StatCell
            label={copy.hazardLabel}
            value={selectedEval ? SURFACE_HAZARD_LABELS[selectedEval.surfaceHazard] : '—'}
            compact
          />
          <StatCell
            label={copy.riskScoreLabel}
            value={selectedEval ? `${selectedEval.riskScore}/100` : '—'}
            accentHex={selectedStyle.accentHex}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:min-h-0">
        <div className="grid grid-cols-3 border-b border-white/[0.08] bg-[#090B0E]/60 px-2 pt-1.5">
          {(['reports', 'advisor', 'inspector'] as const).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative pb-2 pt-1 text-[11px] font-semibold transition-colors ${
                  active ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {copy.tabs[tab]}
                {active ? (
                  <motion.span
                    layoutId="rail-tab-underline"
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-sky-400"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex-1 p-4 lg:overflow-y-auto">
          {activeTab === 'reports' ? (
            <FieldReportsTab
              corridor={corridor}
              reports={evaluation.activeReports}
              lang={lang}
              lastIdempotencyKey={lastIdempotencyKey}
              lastSubmitFeedback={lastSubmitFeedback}
              isSubmitting={isSubmittingReport}
              onSubmitReport={onSubmitReport}
            />
          ) : null}

          {activeTab === 'advisor' ? (
            <AdvisorTab
              corridorId={corridor.id}
              vehicle={vehicle}
              snowChains={snowChains}
              departHourIst={evaluation.departHourIst}
              mode={mode}
              lang={lang}
              onTelemetry={onAdvisorTelemetry}
            />
          ) : null}

          {activeTab === 'inspector' ? <AwsInspectorTab telemetry={telemetry} /> : null}
        </div>
      </div>
    </aside>
  );
}

function StatCell({
  label,
  value,
  compact = false,
  accentHex,
}: {
  label: string;
  value: string;
  compact?: boolean;
  accentHex?: string;
}) {
  return (
    <div className="bg-[#0D1117] px-2.5 py-2">
      <div className="truncate text-[10px] text-slate-400">{label}</div>
      <div
        className={`mt-0.5 truncate font-mono tabular-nums font-semibold text-slate-100 ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
        style={accentHex ? { color: accentHex } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
