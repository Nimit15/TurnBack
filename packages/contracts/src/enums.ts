import { z } from 'zod';

export const VehicleClassSchema = z.enum(['2WD_HATCH', '2WD_SUV', 'AWD_4X4']);
export type VehicleClass = z.infer<typeof VehicleClassSchema>;

export const VerdictSchema = z.enum(['GO', 'CAUTION', '4X4_ONLY', 'DO_NOT_CROSS']);
export type Verdict = z.infer<typeof VerdictSchema>;

export const ReportTypeSchema = z.enum([
  'POLICE_4X4_ONLY',
  'BLACK_ICE_SKID',
  'ROAD_BLOCKED',
  'ROAD_OPEN',
]);
export type ReportType = z.infer<typeof ReportTypeSchema>;

export const ReportFreshnessSchema = z.enum(['FRESH', 'AGING', 'STALE']);
export type ReportFreshness = z.infer<typeof ReportFreshnessSchema>;

export const SurfaceHazardSchema = z.enum([
  'DRY',
  'WET_SLIPPERY',
  'MELT_REFREEZE_BLACK_ICE',
  'HARD_SNOWPACK_ICE',
  'HEAVY_SNOW_LOW_VIS',
]);
export type SurfaceHazard = z.infer<typeof SurfaceHazardSchema>;

export const StorageBackendSchema = z.enum(['LOCAL_DEV', 'SERVERLESS_MEMORY', 'DYNAMODB']);
export type StorageBackend = z.infer<typeof StorageBackendSchema>;
