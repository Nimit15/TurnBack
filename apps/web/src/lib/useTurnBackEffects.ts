'use client';

import type { CorridorDefinition, VehicleClass } from '@turnback/contracts';
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import {
  buildTripQueryString,
  getDefaultCheckpointId,
  parseTripQueryParams,
} from './tripQueryParams';
import type { DemoMode, EvaluateApiResponse } from './types';

export function useTripUrlSync(params: {
  corridors: readonly CorridorDefinition[];
  urlHydrated: boolean;
  setUrlHydrated: (v: boolean) => void;
  selectedCorridorId: string;
  setSelectedCorridorId: (v: string) => void;
  setSelectedCheckpointId: (v: string) => void;
  demoMode: DemoMode;
  setDemoMode: (v: DemoMode) => void;
  vehicle: VehicleClass;
  setVehicle: (v: VehicleClass) => void;
  snowChains: boolean;
  setSnowChains: (v: boolean) => void;
  departHour: string;
  setDepartHour: (v: string) => void;
}) {
  const {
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
  } = params;

  useEffect(() => {
    const p = parseTripQueryParams(window.location.search);
    if (p.corridor) {
      setSelectedCorridorId(p.corridor);
      setSelectedCheckpointId(getDefaultCheckpointId(corridors, p.corridor));
    }
    if (p.mode) setDemoMode(p.mode);
    if (p.vehicle) setVehicle(p.vehicle);
    if (p.chains !== undefined) setSnowChains(p.chains);
    if (p.depart) setDepartHour(p.depart);
    setUrlHydrated(true);
  }, [
    corridors,
    setUrlHydrated,
    setSelectedCorridorId,
    setSelectedCheckpointId,
    setDemoMode,
    setVehicle,
    setSnowChains,
    setDepartHour,
  ]);

  useEffect(() => {
    if (!urlHydrated) return;
    const qs = buildTripQueryString({
      corridor: selectedCorridorId,
      mode: demoMode,
      vehicle,
      chains: snowChains,
      depart: departHour,
    });
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}?${qs}${window.location.hash}`,
    );
  }, [urlHydrated, selectedCorridorId, demoMode, vehicle, snowChains, departHour]);
}

export function usePlaybackAndConnectivity(params: {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  evaluation: EvaluateApiResponse | null;
  setSelectedHourIdx: Dispatch<SetStateAction<number>>;
  setIsOffline: (v: boolean) => void;
  loadEvaluation: () => Promise<void>;
}) {
  const { isPlaying, setIsPlaying, evaluation, setSelectedHourIdx, setIsOffline, loadEvaluation } =
    params;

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
  }, [isPlaying, evaluation, setIsPlaying, setSelectedHourIdx]);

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
  }, [setIsOffline, loadEvaluation]);
}
