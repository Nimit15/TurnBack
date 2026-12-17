'use client';

import type { CorridorDefinition, ReportType, VehicleClass } from '@turnback/contracts';
import { CORRIDORS } from '@turnback/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildEvaluationTelemetry,
  buildReportErrorState,
  buildReportFeedback,
  fetchCorridorEvaluation,
  fetchCorridors,
  loadEvaluationFromCache,
  submitFieldReport,
} from '../lib/apiClient';
import { getDefaultCheckpointId } from '../lib/tripQueryParams';
import {
  INITIAL_INSPECTOR_TELEMETRY,
  type CorridorSummaryItem,
  type DemoMode,
  type EvaluateApiResponse,
  type InspectorTelemetry,
  type Language,
} from '../lib/types';
import { usePlaybackAndConnectivity, useTripUrlSync } from '../lib/useTurnBackEffects';

export function useTurnBackController() {
  const corridors: readonly CorridorDefinition[] = CORRIDORS;
  const [corridorSummaries, setCorridorSummaries] = useState<readonly CorridorSummaryItem[]>([]);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string>(corridors[0]!.id);
  const [demoMode, setDemoMode] = useState<DemoMode>('live');
  const [lang, setLang] = useState<Language>('en');
  const [vehicle, setVehicle] = useState<VehicleClass>('2WD_HATCH');
  const [snowChains, setSnowChains] = useState<boolean>(false);
  const [departHour, setDepartHour] = useState<string>('09:00');
  const [selectedHourIdx, setSelectedHourIdx] = useState<number>(3);
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string>(
    getDefaultCheckpointId(corridors, corridors[0]!.id),
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<EvaluateApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [hasOfflineCache, setHasOfflineCache] = useState<boolean>(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState<boolean>(false);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);
  const [lastSubmitFeedback, setLastSubmitFeedback] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<InspectorTelemetry>(INITIAL_INSPECTOR_TELEMETRY);
  const [urlHydrated, setUrlHydrated] = useState<boolean>(false);

  useTripUrlSync({
    corridors,
    urlHydrated,
    setUrlHydrated,
    selectedCorridorId,
    setSelectedCorridorId,
    setSelectedCheckpointId,
    demoMode,
    setDemoMode,
    vehicle,
    setVehicle,
    snowChains,
    setSnowChains,
    departHour,
    setDepartHour,
  });

  const activeCorridor = useMemo(
    () => corridors.find((c) => c.id === selectedCorridorId) ?? corridors[0]!,
    [corridors, selectedCorridorId],
  );

  const loadEvaluation = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, latencyMs } = await fetchCorridorEvaluation({
        corridorId: selectedCorridorId,
        vehicle,
        chains: snowChains,
        departHour,
        mode: demoMode,
      });
      setEvaluation(data);
      setIsOffline(false);
      setHasOfflineCache(true);
      setTelemetry((p) => ({
        ...p,
        ...buildEvaluationTelemetry(selectedCorridorId, demoMode, data, latencyMs),
      }));
      const idx = data.hourlyTimeline.findIndex((s) => s.timeIst.endsWith(departHour));
      if (idx >= 0) setSelectedHourIdx(idx);
    } catch (err) {
      const cached = loadEvaluationFromCache(selectedCorridorId);
      if (!cached) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load corridor telemetry');
      } else {
        setEvaluation(cached);
        setIsOffline(true);
        setHasOfflineCache(true);
        setTelemetry((p) => ({
          ...p,
          storageBackend: 'OFFLINE_CACHE',
          cacheAgeMinutes: cached.dataFreshness.ageMinutes,
        }));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCorridorId, vehicle, snowChains, departHour, demoMode]);

  useEffect(() => {
    if (urlHydrated) void loadEvaluation();
  }, [urlHydrated, loadEvaluation]);

  useEffect(() => {
    let cancelled = false;
    void fetchCorridors()
      .then((res) => !cancelled && setCorridorSummaries(res.corridors))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  usePlaybackAndConnectivity({
    isPlaying,
    setIsPlaying,
    evaluation,
    setSelectedHourIdx,
    setIsOffline,
    loadEvaluation,
  });

  const handleSelectCorridor = (id: string) => {
    setSelectedCorridorId(id);
    if (demoMode !== 'live' && id !== 'manali-sissu') setDemoMode('live');
    setSelectedCheckpointId(getDefaultCheckpointId(corridors, id));
    setLastSubmitFeedback(null);
  };

  const handleSelectMode = (mode: DemoMode) => {
    setDemoMode(mode);
    if (mode !== 'live') {
      setSelectedCorridorId('manali-sissu');
      setSelectedCheckpointId('sissu');
    }
    setLastSubmitFeedback(null);
  };

  const handleSubmitReport = async (input: {
    checkpointId: string;
    reportType: ReportType;
    note: string;
    idempotencyKey?: string;
  }) => {
    const key =
      input.idempotencyKey ??
      `tb-${selectedCorridorId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setIsSubmittingReport(true);
    try {
      const res = await submitFieldReport({
        corridorId: selectedCorridorId,
        ...input,
        idempotencyKey: key,
      });
      setLastIdempotencyKey(key);
      const { feedback, endpoint, latencyMs, storageBackend, lastReportAction } =
        buildReportFeedback({
          ...res,
          key,
          corridorId: selectedCorridorId,
        });
      setLastSubmitFeedback(feedback);
      setTelemetry((p) => ({
        ...p,
        lastEndpoint: endpoint,
        lastLatencyMs: latencyMs,
        storageBackend,
        lastReportAction,
      }));
      await loadEvaluation();
    } catch (err) {
      const e = buildReportErrorState(err, key);
      setLastSubmitFeedback(e.feedback);
      setTelemetry((p) => ({ ...p, lastReportAction: e.lastReportAction }));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return {
    corridors,
    corridorSummaries,
    activeCorridor,
    selectedCorridorId,
    demoMode,
    lang,
    vehicle,
    snowChains,
    departHour,
    selectedHourIdx,
    selectedCheckpointId,
    isPlaying,
    evaluation,
    loading,
    errorMsg,
    isOffline,
    hasOfflineCache,
    isSubmittingReport,
    lastIdempotencyKey,
    lastSubmitFeedback,
    telemetry,
    setLang,
    setVehicle,
    setSnowChains,
    setDepartHour,
    setSelectedHourIdx,
    setSelectedCheckpointId,
    setIsPlaying,
    setTelemetry,
    loadEvaluation,
    handleSelectCorridor,
    handleSelectMode,
    handleSubmitReport,
  };
}
