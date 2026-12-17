import {
  DEC6_ATAL_REPLAY_NOW_UTC,
  DEC6_ATAL_REPLAY_SNAPSHOT,
  evaluateCorridor,
  requireCorridorById,
} from '@turnback/core';
import { describe, expect, it } from 'vitest';
import { buildPocketCardHtml } from '../lib/pocketCard';
import type { EvaluateApiResponse } from '../lib/types';

describe('Offline Dead-Zone Pocket Card HTML generator', () => {
  it('generates standalone HTML with Turn-Back IST, Dead-Zone tags, 112 helpline, and Open-Meteo attribution', () => {
    const corridor = requireCorridorById('manali-sissu');
    const evaluation = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-06T09:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });

    const apiEval: EvaluateApiResponse = {
      ...evaluation,
      meta: {
        storageBackend: 'LOCAL_DEV',
        cacheAgeMinutes: 0,
        requestDurationMs: 4,
        mode: 'dec6_replay',
      },
    };

    const html = buildPocketCardHtml(corridor, apiEval, 'en');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('12:15 IST');
    expect(html).toContain('DEAD ZONE');
    expect(html).toContain('112');
    expect(html).toContain('01902-222301');
    expect(html).toContain('Open-Meteo (CC BY 4.0)');
    expect(html).toContain('HISTORICAL REPLAY');
    expect(html).toContain('@media print');
    expect(html).toContain('break-inside:avoid');
    expect(html).toContain('color:#111827');
    expect(html).not.toContain('<script');
  });
});
