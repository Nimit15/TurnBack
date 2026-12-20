import { z } from 'zod';
import { CorridorDefinitionSchema } from './corridor.js';
import { VehicleClassSchema } from './enums.js';
import { EvaluationResultSchema } from './evaluation.js';

export const PlaceSuggestionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  admin1: z.string().min(1).optional(),
  country: z.string().min(1),
  countryCode: z.string().min(2).max(4),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  elevationM: z.number().finite().min(-500).max(9000),
});
export type PlaceSuggestion = z.infer<typeof PlaceSuggestionSchema>;

export const PlacesSearchResponseSchema = z.object({
  query: z.string(),
  results: z.array(PlaceSuggestionSchema),
});
export type PlacesSearchResponse = z.infer<typeof PlacesSearchResponseSchema>;

export const RoutingSourceSchema = z.enum(['OSRM', 'GEODESIC_FALLBACK']);
export type RoutingSource = z.infer<typeof RoutingSourceSchema>;

export const CustomRoutePlanRequestSchema = z.object({
  origin: PlaceSuggestionSchema,
  destination: PlaceSuggestionSchema,
  vehicle: VehicleClassSchema,
  snowChains: z.boolean(),
  departHourIst: z.number().int().min(6).max(22),
});
export type CustomRoutePlanRequest = z.infer<typeof CustomRoutePlanRequestSchema>;

export const TelemetrySummaryPointSchema = z.object({
  timeIst: z.string(),
  temperature2m: z.number(),
  soilTemperature0cm: z.number(),
  snowfallCm: z.number(),
  visibilityM: z.number(),
  freezingLevelHeightM: z.number(),
  windSpeed10mKmh: z.number(),
});

export const CustomRoutePlanResponseSchema = z.object({
  corridor: CorridorDefinitionSchema,
  evaluation: EvaluationResultSchema,
  telemetryByCheckpoint: z.record(z.string(), z.array(TelemetrySummaryPointSchema)).optional(),
  routingSource: RoutingSourceSchema,
  totalDistanceKm: z.number().finite().min(0),
  estimatedClearMinutes: z.number().int().min(0),
  sampledPointCount: z.number().int().min(2),
});
export type CustomRoutePlanResponse = z.infer<typeof CustomRoutePlanResponseSchema>;

export const CustomRouteAdviseRequestSchema = z.object({
  question: z.string().trim().min(1).max(500),
  corridor: CorridorDefinitionSchema,
  evaluation: EvaluationResultSchema,
});
export type CustomRouteAdviseRequest = z.infer<typeof CustomRouteAdviseRequestSchema>;
