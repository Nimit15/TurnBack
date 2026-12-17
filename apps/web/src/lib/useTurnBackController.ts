'use client';

import type { CorridorDefinition, ReportType, VehicleClass } from '@turnback/contracts';
import { CORRIDORS } from '@turnback/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiHttpError,
  fetchCorridorEvaluation,
  fetchCorridors,
  loadEvaluationFromCache,
  submitFieldReport,
} from '../lib/apiClient';
import type {
  CorridorSummaryItem,
  DemoMode,
  EvaluateApiResponse,
  InspectorTelemetry,
  Language,
} from '../lib/types';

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
    corridors[0]!.checkpoints[corridors[0]!.checkpoints.length - 1]!.id,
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
  const [telemetry, setTelemetry] = useState<InspectorTelemetry>({
    lastEndpoint: 'GET /corridors/manali-sissu/evaluate',
    lastLatencyMs: null,
    storageBackend: 'LOCAL_DEV',
    cacheAgeMinutes: null,
    lastReportAction: null,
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
      setTelemetry((prev) => ({
        ...prev,
        lastEndpoint: `GET /corridors/${selectedCorridorId}/evaluate?mode=${demoMode}`,
        lastLatencyMs: latencyMs,
        storageBackend: data.meta.storageBackend,
        cacheAgeMinutes: data.meta.cacheAgeMinutes,
      }));
      const departIdx = data.hourlyTimeline.findIndex((s) => s.timeIst.endsWith(departHour));
      if (departIdx >= 0) {
        setSelectedHourIdx(departIdx);
      }
    } catch (err) {
      const cached = loadEvaluationFromCache(selectedCorridorId);
      if (cached) {
        setEvaluation(cached);
        setIsOffline(true);
        setHasOfflineCache(true);
        setTelemetry((prev) => ({
          ...prev,
          storageBackend: 'OFFLINE_CACHE',
          cacheAgeMinutes: cached.dataFreshness.ageMinutes,
        }));
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load corridor telemetry');
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCorridorId, vehicle, snowChains, departHour, demoMode]);

  useEffect(() => {
    void loadEvaluation();
  }, [loadEvaluation]);

  useEffect(() => {
    let cancelled = false;
    void fetchCorridors()
      .then((res) => {
        if (!cancelled) setCorridorSummaries(res.corridors);
      })
      .catch(() => {
        // Non-blocking: fall back to static corridor list if summary fetch fails.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || !evaluation) return;
    const maxIdx = evaluation.hourlyTimeline.length - 1;
    const timer = window.setInterval(() => {
      setSelectedHourIdx((prev) => {
        if (prev >= maxIdx) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying, evaluation]);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      void loadEvaluation();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [loadEvaluation]);

  const handleSelectCorridor = (id: string) => {
    setSelectedCorridorId(id);
    if (demoMode !== 'live' && id !== 'manali-sissu') {
      setDemoMode('live');
    }
    const target = corridors.find((c) => c.id === id);
    if (target) {
      setSelectedCheckpointId(target.checkpoints[target.checkpoints.length - 1]!.id);
    }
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
        checkpointId: input.checkpointId,
        reportType: input.reportType,
        note: input.note,
        idempotencyKey: key,
      });
      setLastIdempotencyKey(key);
      const outcome = res.data.duplicateIgnored ? '200 DUPLICATE_IGNORED' : '201 CREATED';
      setLastSubmitFeedback(
        res.data.duplicateIgnored
          ? `HTTP 200 DUPLICATE_IGNORED (key ${key.slice(0, 16)}...) — original report preserved`
          : `HTTP 201 CREATED (${res.data.report.reportId.slice(0, 14)})`,
      );
      setTelemetry((prev) => ({
        ...prev,
        lastEndpoint: `POST /corridors/${selectedCorridorId}/reports`,
        lastLatencyMs: res.latencyMs,
        storageBackend: res.data.storageBackend,
        lastReportAction: {
          statusCode: res.statusCode,
          outcome,
          idempotencyKeyPreview: key.slice(0, 22),
          reportId: res.data.report.reportId,
          atIso: new Date().toISOString(),
        },
      }));
      await loadEvaluation();
    } catch (err) {
      const status = err instanceof ApiHttpError ? err.statusCode : 500;
      const outcome = status === 429 ? '429 RATE_LIMITED' : 'ERROR';
      setLastSubmitFeedback(
        err instanceof Error ? `HTTP ${status}: ${err.message}` : 'Report failed',
      );
      setTelemetry((prev) => ({
        ...prev,
        lastReportAction: {
          statusCode: status,
          outcome,
          idempotencyKeyPreview: key.slice(0, 22),
          atIso: new Date().toISOString(),
        },
      }));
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
