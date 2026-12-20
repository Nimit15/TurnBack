import { describe, expect, it } from 'vitest';
import type { PlaceSuggestion } from '@turnback/contracts';
import {
  buildCustomCorridorFromProfile,
  buildGeodesicPath,
  haversineDistanceKm,
  samplePolylinePoints,
  selectPeakPreservingIndices,
} from '../customCorridorBuilder.js';

const SRINAGAR: PlaceSuggestion = {
  id: '1255634',
  name: 'Srinagar',
  admin1: 'Jammu and Kashmir',
  country: 'India',
  countryCode: 'IN',
  latitude: 34.0837,
  longitude: 74.7973,
  elevationM: 1585,
};

const GULMARG: PlaceSuggestion = {
  id: '1270804',
  name: 'Gulmarg',
  admin1: 'Jammu and Kashmir',
  country: 'India',
  countryCode: 'IN',
  latitude: 34.0484,
  longitude: 74.3805,
  elevationM: 2650,
};

describe('customCorridorBuilder', () => {
  it('computes reasonable Haversine distance between Srinagar and Gulmarg', () => {
    const km = haversineDistanceKm(SRINAGAR, GULMARG);
    expect(km).toBeGreaterThan(35);
    expect(km).toBeLessThan(45);
  });

  it('builds a geodesic fallback path with 1.35x mountain road factor and monotonic distances', () => {
    const straight = haversineDistanceKm(SRINAGAR, GULMARG);
    const path = buildGeodesicPath(SRINAGAR, GULMARG, 20);
    expect(path.points).toHaveLength(20);
    expect(path.totalDistanceKm).toBeCloseTo(straight * 1.35, 1);
    expect(path.estimatedMinutes).toBeGreaterThan(60);
    for (let i = 1; i < path.points.length; i++) {
      expect(path.points[i]!.distanceKm).toBeGreaterThan(path.points[i - 1]!.distanceKm);
    }
  });

  it('samples polylines evenly while preserving start and end coordinates', () => {
    const coords = Array.from({ length: 50 }, (_, i) => ({
      latitude: 32.0 + i * 0.01,
      longitude: 77.0 + i * 0.01,
    }));
    const sampled = samplePolylinePoints(coords, 12, 80);
    expect(sampled).toHaveLength(12);
    expect(sampled[0]!.latitude).toBeCloseTo(32.0, 4);
    expect(sampled[sampled.length - 1]!.latitude).toBeCloseTo(32.49, 4);
    expect(sampled[sampled.length - 1]!.distanceKm).toBeCloseTo(80, 1);
  });

  it('always preserves a 3,900m mid-route pass summit between two 1,800m valleys', () => {
    const samples = Array.from({ length: 20 }, (_, i) => ({
      latitude: 32.0 + i * 0.02,
      longitude: 77.0 + i * 0.01,
      distanceKm: i * 4,
      elevationM: i === 7 ? 3900 : 1800 + Math.round(Math.sin((i / 19) * Math.PI) * 350),
    }));

    const { indices, summitIndex } = selectPeakPreservingIndices(samples, 6);
    expect(summitIndex).toBe(7);
    expect(indices).toContain(7);
    expect(indices).toContain(0);
    expect(indices).toContain(19);
    expect(indices.length).toBeLessThanOrEqual(6);

    const corridor = buildCustomCorridorFromProfile({
      origin: { ...SRINAGAR, name: 'Valley A', elevationM: 1800 },
      destination: { ...GULMARG, name: 'Valley B', elevationM: 1800 },
      samples,
      totalDistanceKm: 76,
      estimatedClearMinutes: 130,
    });

    const summitCp = corridor.checkpoints.find((c) => c.id === 'cp-summit');
    expect(summitCp).toBeDefined();
    expect(summitCp?.elevationM).toBe(3900);
    expect(summitCp?.isHighPass).toBe(true);
    expect(summitCp?.hasMobileNetwork).toBe(false);
    expect(summitCp?.name).toBe('High Pass Summit');
  });

  it('maintains strictly ordered distances and drive times across all checkpoints', () => {
    const samples = Array.from({ length: 18 }, (_, i) => ({
      latitude: 34.08 - i * 0.002,
      longitude: 74.8 - i * 0.02,
      distanceKm: i * 3.1,
      elevationM: 1585 + i * 62,
    }));

    const corridor = buildCustomCorridorFromProfile({
      origin: SRINAGAR,
      destination: GULMARG,
      samples,
      totalDistanceKm: 52.7,
      estimatedClearMinutes: 88,
    });

    expect(corridor.checkpoints.length).toBeGreaterThanOrEqual(4);
    expect(corridor.checkpoints.length).toBeLessThanOrEqual(6);
    expect(corridor.checkpoints[0]!.distanceFromStartKm).toBe(0);
    expect(corridor.checkpoints[0]!.baseDriveMinutesFromStart).toBe(0);
    expect(corridor.checkpoints[corridor.checkpoints.length - 1]!.baseDriveMinutesFromStart).toBe(
      88,
    );

    for (let i = 1; i < corridor.checkpoints.length; i++) {
      expect(corridor.checkpoints[i]!.distanceFromStartKm).toBeGreaterThanOrEqual(
        corridor.checkpoints[i - 1]!.distanceFromStartKm,
      );
      expect(corridor.checkpoints[i]!.baseDriveMinutesFromStart).toBeGreaterThanOrEqual(
        corridor.checkpoints[i - 1]!.baseDriveMinutesFromStart,
      );
    }
  });

  it('handles minimum 2-point routes gracefully', () => {
    const corridor = buildCustomCorridorFromProfile({
      origin: SRINAGAR,
      destination: GULMARG,
      samples: [
        {
          latitude: SRINAGAR.latitude,
          longitude: SRINAGAR.longitude,
          distanceKm: 0,
          elevationM: 1585,
        },
        {
          latitude: GULMARG.latitude,
          longitude: GULMARG.longitude,
          distanceKm: 51,
          elevationM: 2650,
        },
      ],
      totalDistanceKm: 51,
      estimatedClearMinutes: 80,
    });

    expect(corridor.checkpoints).toHaveLength(2);
    expect(corridor.checkpoints[0]!.id).toBe('cp-start');
    expect(corridor.checkpoints[1]!.id).toBe('cp-end');
    expect(corridor.checkpoints[1]!.isHighPass).toBe(true);
  });

  it('flags checkpoints within 300m of peak as high pass when peak >= 1800m', () => {
    const samples = [
      { latitude: 30.0, longitude: 78.0, distanceKm: 0, elevationM: 900 },
      { latitude: 30.1, longitude: 78.1, distanceKm: 15, elevationM: 1750 },
      { latitude: 30.2, longitude: 78.2, distanceKm: 30, elevationM: 2020 },
      { latitude: 30.3, longitude: 78.3, distanceKm: 45, elevationM: 1400 },
    ];
    const corridor = buildCustomCorridorFromProfile({
      origin: { ...SRINAGAR, name: 'Dehradun', elevationM: 900 },
      destination: { ...GULMARG, name: 'Mussoorie', elevationM: 1400 },
      samples,
      totalDistanceKm: 45,
      estimatedClearMinutes: 90,
    });

    const summit = corridor.checkpoints.find((c) => c.elevationM === 2020);
    const nearPeak = corridor.checkpoints.find((c) => c.elevationM === 1750);
    expect(summit?.isHighPass).toBe(true);
    expect(nearPeak?.isHighPass).toBe(true);
    expect(corridor.checkpoints[0]?.isHighPass).toBe(false);
  });
});
