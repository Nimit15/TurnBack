import { z } from 'zod';

export const EmergencyHelplinesSchema = z.object({
  national: z.literal('112'),
  localLabel: z.string().min(1),
  localNumber: z.string().min(1),
});
export type EmergencyHelplines = z.infer<typeof EmergencyHelplinesSchema>;

export const CorridorCheckpointSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameHi: z.string().min(1),
  elevationM: z.number().finite().min(0).max(7000),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  distanceFromStartKm: z.number().finite().min(0),
  baseDriveMinutesFromStart: z.number().int().min(0),
  hasMobileNetwork: z.boolean(),
  shelterTown: z.string().min(1),
  isHighPass: z.boolean(),
});
export type CorridorCheckpoint = z.infer<typeof CorridorCheckpointSchema>;

export const CorridorDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameHi: z.string().min(1),
  state: z.string().min(1),
  regionLabel: z.string().min(1),
  emergencyHelplines: EmergencyHelplinesSchema,
  checkpoints: z.array(CorridorCheckpointSchema).min(2),
});
export type CorridorDefinition = z.infer<typeof CorridorDefinitionSchema>;
