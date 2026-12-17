import { z } from 'zod';
import { ReportTypeSchema, VehicleClassSchema, VerdictSchema } from './enums.js';
import { SafeAlternativeSchema } from './evaluation.js';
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
  principalVehicle: VehicleClassSchema.optional(),
  corridorVerdict: VerdictSchema.optional(),
});
export type CedarAuditEntry = z.infer<typeof CedarAuditEntrySchema>;

export const AdvisorModeSchema = z.enum(['STRANDS_CEDAR_LLM', 'CEDAR_POLICY_ONLY']);
export type AdvisorMode = z.infer<typeof AdvisorModeSchema>;

export const AdvisorResponseSchema = z.object({
  corridorId: z.string().min(1),
  advice: z.string().min(1),
  referencedTurnBackTimeIst: z.string().nullable(),
  referencedVerdict: VerdictSchema,
  safeAlternative: SafeAlternativeSchema.nullable().optional(),
  cedarAudit: z.array(CedarAuditEntrySchema),
  modelId: z.string().min(1),
  advisorMode: AdvisorModeSchema.default('CEDAR_POLICY_ONLY'),
  engineLabel: z.string().min(1).default('AWS Strands SDK + AWS Cedar'),
  notice: z.string().min(1).optional(),
  generatedAtUtc: z.string().min(1),
});
export type AdvisorResponse = z.infer<typeof AdvisorResponseSchema>;
