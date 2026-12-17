import { VehicleClassSchema, type VehicleClass } from '@turnback/contracts';
import { CORRIDORS } from '@turnback/core';
import { z } from 'zod';
import type { DemoMode } from './types';

const DemoModeSchema = z.enum(['live', 'dec6_replay', 'barrier_demo']);
const ChainsParamSchema = z
  .enum(['true', 'false', '1', '0'])
  .transform((val) => val === 'true' || val === '1');
const DepartParamSchema = z
  .string()
  .trim()
  .regex(/^([6-9]|0[6-9]|1[0-8])(?::00)?$/)
  .transform((raw) => {
    const hourPart = raw.includes(':') ? raw.split(':')[0]! : raw;
    return `${hourPart.padStart(2, '0')}:00`;
  });

const VALID_CORRIDOR_IDS = new Set(CORRIDORS.map((c) => c.id));

export interface ParsedTripQueryParams {
  corridor?: string;
  mode?: DemoMode;
  vehicle?: VehicleClass;
  chains?: boolean;
  depart?: string;
}

export function parseTripQueryParams(search: string): ParsedTripQueryParams {
  const params = new URLSearchParams(search);
  const out: ParsedTripQueryParams = {};

  const rawCorridor = params.get('corridor')?.trim();
  if (rawCorridor && VALID_CORRIDOR_IDS.has(rawCorridor)) {
    out.corridor = rawCorridor;
  }

  const parsedMode = DemoModeSchema.safeParse(params.get('mode')?.trim());
  if (parsedMode.success) {
    out.mode = parsedMode.data;
  }

  const parsedVehicle = VehicleClassSchema.safeParse(params.get('vehicle')?.trim());
  if (parsedVehicle.success) {
    out.vehicle = parsedVehicle.data;
  }

  const parsedChains = ChainsParamSchema.safeParse(params.get('chains')?.trim().toLowerCase());
  if (parsedChains.success) {
    out.chains = parsedChains.data;
  }

  const parsedDepart = DepartParamSchema.safeParse(params.get('depart')?.trim());
  if (parsedDepart.success) {
    out.depart = parsedDepart.data;
  }

  if (out.mode && out.mode !== 'live') {
    if (out.corridor && out.corridor !== 'manali-sissu') {
      out.mode = 'live';
    } else if (!out.corridor) {
      out.corridor = 'manali-sissu';
    }
  }

  return out;
}

export function getDefaultCheckpointId(
  corridors: readonly { id: string; checkpoints: readonly { id: string }[] }[],
  corridorId: string,
): string {
  const target = corridors.find((c) => c.id === corridorId) ?? corridors[0];
  return target?.checkpoints[target.checkpoints.length - 1]?.id ?? '';
}

export function buildTripQueryString(input: {
  corridor: string;
  mode: DemoMode;
  vehicle: VehicleClass;
  chains: boolean;
  depart: string;
}): string {
  const params = new URLSearchParams({
    corridor: input.corridor,
    mode: input.mode,
    vehicle: input.vehicle,
    chains: String(input.chains),
    depart: input.depart,
  });
  return params.toString();
}
