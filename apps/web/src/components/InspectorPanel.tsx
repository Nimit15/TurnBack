'use client';

import type {
  CorridorDefinition,
  DecayedFieldReport,
  ReportType,
  VehicleClass,
} from '@turnback/contracts';
import { useState } from 'react';
import { UI_COPY } from '../lib/i18n';
import type { DemoMode, InspectorTelemetry, Language } from '../lib/types';
import { AdvisorTab } from './AdvisorTab';
import { AwsInspectorTab } from './AwsInspectorTab';
import { FieldReportsTab } from './FieldReportsTab';

type InspectorTabKey = 'reports' | 'advisor' | 'inspector';

interface InspectorPanelProps {
  corridor: CorridorDefinition;
  reports: readonly DecayedFieldReport[];
  vehicle: VehicleClass;
  snowChains: boolean;
  departHourIst: string;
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
  onAdvisorTelemetry: (endpoint: string, latencyMs: number) => void;
}

export function InspectorPanel({
  corridor,
  reports,
  vehicle,
  snowChains,
  departHourIst,
  mode,
  lang,
  telemetry,
  lastIdempotencyKey,
  lastSubmitFeedback,
  isSubmittingReport,
  onSubmitReport,
  onAdvisorTelemetry,
}: InspectorPanelProps) {
  const copy = UI_COPY[lang];
  const [activeTab, setActiveTab] = useState<InspectorTabKey>('reports');

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#131B24] p-4">
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0B1117] p-1">
        {(['reports', 'advisor', 'inspector'] as const).map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                active ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {copy.tabs[tab]}
            </button>
          );
        })}
      </div>

      {activeTab === 'reports' ? (
        <FieldReportsTab
          corridor={corridor}
          reports={reports}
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
          departHourIst={departHourIst}
          mode={mode}
          lang={lang}
          onTelemetry={onAdvisorTelemetry}
        />
      ) : null}

      {activeTab === 'inspector' ? <AwsInspectorTab telemetry={telemetry} /> : null}
    </aside>
  );
}
