import { describe, expect, it } from 'vitest';
import {
  CORRIDORS,
  getCorridorById,
  listCorridors,
  parseOpenMeteoSnapshots,
  countNullFieldsInOpenMeteoResponse,
  requireCorridorById,
} from '../index.js';

describe('corridors and openMeteoParser', () => {
  it('defines 5 Himalayan corridors with exactly 22 checkpoints', () => {
    const corridors = listCorridors();
    expect(corridors).toHaveLength(5);

    const totalCheckpoints = corridors.reduce((sum, c) => sum + c.checkpoints.length, 0);
    expect(totalCheckpoints).toBe(22);

    const ids = new Set(corridors.map((c) => c.id));
    expect(ids).toEqual(
      new Set([
        'manali-sissu',
        'shimla-narkanda',
        'joshimath-auli',
        'mussoorie-dhanaulti',
        'gangtok-tsomgo',
      ]),
    );
  });

  it('flags known mobile dead-zone checkpoints accurately', () => {
    const manali = requireCorridorById('manali-sissu');
    const networkById = new Map(manali.checkpoints.map((c) => [c.id, c.hasMobileNetwork]));
    expect(networkById.get('manali')).toBe(true);
    expect(networkById.get('dhundi')).toBe(false);
    expect(networkById.get('atal-south-portal')).toBe(false);
    expect(networkById.get('sissu')).toBe(false);
    expect(getCorridorById('unknown-corridor')).toBeUndefined();
  });

  it('parses batched multi-location Open-Meteo payload preserving past_days=2 history', () => {
    const corridor = requireCorridorById('manali-sissu');
    const times = ['2026-12-15T00:00', '2026-12-16T00:00', '2026-12-17T09:00'];
    const raw = corridor.checkpoints.map((cp) => ({
      latitude: cp.latitude,
      longitude: cp.longitude,
      elevation: cp.elevationM,
      timezone: 'Asia/Kolkata',
      hourly: {
        time: times,
        temperature_2m: [-1, 0, 1],
        dew_point_2m: [-3, -2, -1],
        soil_temperature_0cm: [-2, -1, 0],
        snowfall: [0.5, 0, 0],
        snow_depth: [0.02, 0.02, 0.01],
        precipitation: [0.5, 0, 0],
        freezing_level_height: [2600, 2700, 2900],
        visibility: [8000, 9000, 10000],
        wind_speed_10m: [10, 12, 14],
        is_day: [0, 0, 1],
      },
    }));

    const snapshots = parseOpenMeteoSnapshots([corridor], raw, {
      fetchedAtUtc: '2026-12-17T03:30:00.000Z',
    });

    expect(snapshots).toHaveLength(1);
    const firstSnap = snapshots[0]!;
    expect(firstSnap.checkpoints['manali']).toHaveLength(3);
    expect(firstSnap.checkpoints['manali']![0]!.timeIst).toBe('2026-12-15T00:00');
    expect(countNullFieldsInOpenMeteoResponse(raw).totalNullValues).toBe(0);
  });

  it('handles null values and single-location object responses gracefully', () => {
    const oneCheckpointCorridor = {
      ...CORRIDORS[0]!,
      checkpoints: [CORRIDORS[0]!.checkpoints[0]!],
    };
    const singleRaw = {
      latitude: 32.2432,
      longitude: 77.1892,
      elevation: 2050,
      hourly: {
        time: ['2026-12-17T08:00', '2026-12-17T09:00'],
        temperature_2m: [null, 2.5],
        dew_point_2m: [-2, null],
        soil_temperature_0cm: [null, null],
        snowfall: [null, 0],
        snow_depth: [0, 0],
        precipitation: [0, 0],
        freezing_level_height: [2600, 2700],
        visibility: [null, 10000],
        wind_speed_10m: [10, 12],
        is_day: [1, 1],
      },
    };

    const nullReport = countNullFieldsInOpenMeteoResponse(singleRaw);
    expect(nullReport.totalNullValues).toBe(6);

    const parsed = parseOpenMeteoSnapshots([oneCheckpointCorridor], singleRaw, {
      fetchedAtUtc: '2026-12-17T03:30:00.000Z',
    });
    const manaliPts = parsed[0]!.checkpoints['manali']!;
    expect(manaliPts).toHaveLength(2);
    expect(manaliPts[0]!.temperature2m).toBe(2.5);
    expect(manaliPts[1]!.dewPoint2m).toBe(-2);
    expect(manaliPts[0]!.soilTemperature0cm).toBe(0);
  });
});
