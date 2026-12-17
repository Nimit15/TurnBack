import { z } from 'zod';

export const IstHourStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:00$/, 'Expected IST hourly timestamp YYYY-MM-DDTHH:00');
export type IstHourString = z.infer<typeof IstHourStringSchema>;

export const HourlyWeatherPointSchema = z.object({
  timeIst: IstHourStringSchema,
  temperature2m: z.number().finite(),
  dewPoint2m: z.number().finite(),
  soilTemperature0cm: z.number().finite(),
  snowfallCm: z.number().finite().min(0),
  snowDepthM: z.number().finite().min(0),
  precipitationMm: z.number().finite().min(0),
  freezingLevelHeightM: z.number().finite(),
  visibilityM: z.number().finite().min(0),
  windSpeed10mKmh: z.number().finite().min(0),
  isDay: z.union([z.literal(0), z.literal(1)]),
});
export type HourlyWeatherPoint = z.infer<typeof HourlyWeatherPointSchema>;

export const CorridorWeatherSnapshotSchema = z.object({
  corridorId: z.string().min(1),
  fetchedAtUtc: z.string().min(1),
  sourceModel: z.string().min(1),
  isHistoricalReplay: z.boolean(),
  checkpoints: z.record(z.string(), z.array(HourlyWeatherPointSchema)),
});
export type CorridorWeatherSnapshot = z.infer<typeof CorridorWeatherSnapshotSchema>;
