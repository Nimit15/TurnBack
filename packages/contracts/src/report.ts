import { z } from 'zod';
import { ReportFreshnessSchema, ReportTypeSchema } from './enums.js';

export const FieldReportSchema = z.object({
  reportId: z.string().min(1),
  corridorId: z.string().min(1),
  checkpointId: z.string().min(1),
  reportType: ReportTypeSchema,
  reportedAtUtc: z.string().min(1),
  note: z.string().max(280).optional(),
  clientIdHash: z.string().min(1).optional(),
});
export type FieldReport = z.infer<typeof FieldReportSchema>;

export const DecayedFieldReportSchema = FieldReportSchema.extend({
  ageMinutes: z.number().finite().min(0),
  freshness: ReportFreshnessSchema,
  effectiveWeight: z.number().min(0).max(1),
  ignoredForSafetyClearance: z.boolean(),
});
export type DecayedFieldReport = z.infer<typeof DecayedFieldReportSchema>;
