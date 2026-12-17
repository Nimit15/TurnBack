import { z } from 'zod';
import { ReportTypeSchema, VehicleClassSchema, VerdictSchema } from './enums.js';
import { FieldReportSchema } from './report.js';
import { IstHourStringSchema } from './weather.js';

export const CreateReportRequestSchema = z.object({
  corridorId: z.string().min(1),
  checkpointId: z.string().min(1),
  reportType: ReportTypeSchema,
  note: z.string().trim().max(280).optional(),
  idempotencyKey: z.string().min(8).max(128),
});
export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;

export const CreateReportResponseSchema = z.object({
  report: FieldReportSchema,
  idempotentReplay: z.boolean(),
});
export type CreateReportResponse = z.infer<typeof CreateReportResponseSchema>;

export const AdviseRequestSchema = z.object({
  corridorId: z.string().min(1),
  vehicle: VehicleClassSchema,
  snowChains: z.boolean(),
  departHourIst: IstHourStringSchema,
  question: z.string().trim().min(1).max(500),
  mode: z.enum(['LIVE', 'DEC6_REPLAY', 'BARRIER_DEMO']).default('LIVE'),
});
export type AdviseRequest = z.infer<typeof AdviseRequestSchema>;

export const CedarAuditEntrySchema = z.object({
  action: z.string().min(1),
  decision: z.enum(['ALLOW', 'DENY']),
  reason: z.string().min(1),
  evaluatedAtUtc: z.string().min(1),
  policyId: z.string().min(1).optional(),
});
export type CedarAuditEntry = z.infer<typeof CedarAuditEntrySchema>;

export const AdvisorResponseSchema = z.object({
  corridorId: z.string().min(1),
  advice: z.string().min(1),
  referencedTurnBackTimeIst: z.string().nullable(),
  referencedVerdict: VerdictSchema,
  cedarAudit: z.array(CedarAuditEntrySchema),
  modelId: z.string().min(1),
  generatedAtUtc: z.string().min(1),
});
export type AdvisorResponse = z.infer<typeof AdvisorResponseSchema>;
