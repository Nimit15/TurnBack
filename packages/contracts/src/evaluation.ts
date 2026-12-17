import { z } from 'zod';
import { SurfaceHazardSchema, VehicleClassSchema, VerdictSchema } from './enums.js';
import { DecayedFieldReportSchema } from './report.js';
import { IstHourStringSchema } from './weather.js';

export const CheckpointHourEvaluationSchema = z.object({
  checkpointId: z.string().min(1),
  timeIst: IstHourStringSchema,
  riskScore: z.number().int().min(0).max(100),
  surfaceHazard: SurfaceHazardSchema,
  blackIceLikely: z.boolean(),
  aboveFreezingLevel: z.boolean(),
  verdict: VerdictSchema,
  reasons: z.array(z.string()),
});
export type CheckpointHourEvaluation = z.infer<typeof CheckpointHourEvaluationSchema>;

export const HourlyTimelineSlotSchema = z.object({
  timeIst: IstHourStringSchema,
  corridorFreezingLevelM: z.number().finite(),
  worstVerdict: VerdictSchema,
  peakRiskScore: z.number().int().min(0).max(100),
  checkpoints: z.array(CheckpointHourEvaluationSchema),
});
export type HourlyTimelineSlot = z.infer<typeof HourlyTimelineSlotSchema>;

export const SafeAlternativeSchema = z.object({
  checkpointId: z.string().min(1),
  checkpointName: z.string().min(1),
  elevationM: z.number().finite(),
  verdict: VerdictSchema,
  safeUntilIst: z.string().nullable(),
  reason: z.string().min(1),
});
export type SafeAlternative = z.infer<typeof SafeAlternativeSchema>;

export const DataFreshnessSchema = z.object({
  fetchedAtUtc: z.string().min(1),
  ageMinutes: z.number().finite().min(0),
  isStale: z.boolean(),
  attribution: z.string().min(1),
});
export type DataFreshness = z.infer<typeof DataFreshnessSchema>;

export const EvaluationResultSchema = z.object({
  corridorId: z.string().min(1),
  corridorName: z.string().min(1),
  evaluatedAtUtc: z.string().min(1),
  vehicle: VehicleClassSchema,
  snowChains: z.boolean(),
  departHourIst: IstHourStringSchema,
  verdict: VerdictSchema,
  verdictLabelEn: z.string().min(1),
  verdictLabelHi: z.string().min(1),
  turnBackTimeIst: z.string().nullable(),
  turnBackSummaryEn: z.string().min(1),
  turnBackSummaryHi: z.string().min(1),
  peakRiskScore: z.number().int().min(0).max(100),
  worstCheckpointId: z.string().min(1),
  primaryReasons: z.array(z.string()),
  hourlyTimeline: z.array(HourlyTimelineSlotSchema),
  activeReports: z.array(DecayedFieldReportSchema),
  safeAlternative: SafeAlternativeSchema.nullable(),
  dataFreshness: DataFreshnessSchema,
  isHistoricalReplay: z.boolean(),
});
export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;
