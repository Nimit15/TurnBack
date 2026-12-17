import { describe, expect, it } from 'vitest';
import { buildTripQueryString, parseTripQueryParams } from '../lib/tripQueryParams';

describe('Shareable Trip Query Params', () => {
  it('parses valid corridor, mode, vehicle, chains, and short/full depart params', () => {
    expect(
      parseTripQueryParams(
        '?corridor=manali-sissu&mode=dec6_replay&vehicle=AWD_4X4&chains=true&depart=9',
      ),
    ).toEqual({
      corridor: 'manali-sissu',
      mode: 'dec6_replay',
      vehicle: 'AWD_4X4',
      chains: true,
      depart: '09:00',
    });

    expect(parseTripQueryParams('?depart=15:00&chains=0&mode=barrier_demo')).toEqual({
      corridor: 'manali-sissu',
      mode: 'barrier_demo',
      chains: false,
      depart: '15:00',
    });
  });

  it('ignores invalid query values gracefully and normalizes non-manali replay mode to live', () => {
    expect(
      parseTripQueryParams(
        '?corridor=shimla-narkanda&mode=dec6_replay&vehicle=MOTORBIKE&chains=maybe&depart=25',
      ),
    ).toEqual({
      corridor: 'shimla-narkanda',
      mode: 'live',
    });
  });

  it('builds deterministic query string for replaceState sharing', () => {
    expect(
      buildTripQueryString({
        corridor: 'leh-khardungla',
        mode: 'live',
        vehicle: '2WD_SUV',
        chains: true,
        depart: '08:00',
      }),
    ).toBe('corridor=leh-khardungla&mode=live&vehicle=2WD_SUV&chains=true&depart=08%3A00');
  });
});
