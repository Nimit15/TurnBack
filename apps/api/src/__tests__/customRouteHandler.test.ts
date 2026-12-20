import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AdvisorResponse,
  CustomRoutePlanResponse,
  PlaceSuggestion,
} from '@turnback/contracts';
import { handleApiRequest } from '../handlers/router.js';
import type { ApiDependencies } from '../handlers/types.js';
import { clearCustomRouteCaches } from '../services/customRoutePlanner.js';
import { WeatherIngestor } from '../services/ingestor.js';
import { LocalStorageRepository } from '../storage/localRepository.js';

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

function makeHourlyBlock(lat: number, lon: number, elev: number, severe: boolean) {
  const times: string[] = [];
  for (let h = 0; h < 24; h++) {
    times.push(`2026-12-20T${String(h).padStart(2, '0')}:00`);
  }
  return {
    latitude: lat,
    longitude: lon,
    elevation: elev,
    timezone: 'Asia/Kolkata',
    hourly: {
      time: times,
      temperature_2m: times.map(() => (severe ? -5 : 6)),
      dew_point_2m: times.map(() => (severe ? -5.5 : 1)),
      soil_temperature_0cm: times.map(() => (severe ? -3 : 4)),
      snowfall: times.map(() => (severe ? 2.5 : 0)),
      snow_depth: times.map(() => (severe ? 0.35 : 0)),
      precipitation: times.map(() => (severe ? 2.5 : 0)),
      freezing_level_height: times.map(() => (severe ? 2100 : 3800)),
      visibility: times.map(() => (severe ? 800 : 12000)),
      wind_speed_10m: times.map(() => (severe ? 32 : 8)),
      is_day: times.map((_, i) => (i >= 7 && i <= 17 ? 1 : 0)),
    },
  };
}

function makeDeps(fetchFn: typeof fetch): ApiDependencies {
  const repo = new LocalStorageRepository();
  const ingestor = new WeatherIngestor(repo, { fetchFn });
  return {
    repo,
    ingestor,
    fetchFn,
    now: () => new Date('2026-12-20T04:00:00Z'),
  };
}

describe('customRouteHandler', () => {
  beforeEach(() => {
    clearCustomRouteCaches();
    vi.restoreAllMocks();
  });

  it('returns empty results for very short geocoding queries without calling upstream', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/places/search',
        query: { q: 's' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      makeDeps(fetchFn),
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as { results: PlaceSuggestion[] }).results).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('proxies Open-Meteo Geocoding and sorts Indian matches before global matches', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                id: 1,
                name: 'Manali',
                admin1: 'Texas',
                country: 'United States',
                country_code: 'US',
                latitude: 30.1,
                longitude: -97.1,
                elevation: 120,
              },
              {
                id: 2,
                name: 'Manali',
                admin1: 'Himachal Pradesh',
                country: 'India',
                country_code: 'IN',
                latitude: 32.24,
                longitude: 77.19,
                elevation: 2050,
              },
            ],
          }),
          { status: 200 },
        ),
    );

    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/places/search',
        query: { q: 'Manali' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      makeDeps(fetchFn),
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as { results: PlaceSuggestion[] };
    expect(body.results).toHaveLength(2);
    expect(body.results[0]?.countryCode).toBe('IN');
    expect(body.results[0]?.elevationM).toBe(2050);
  });

  it('plans a custom route via OSRM + Copernicus elevation + Open-Meteo weather', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.includes('router.project-osrm.org')) {
        const coords = Array.from({ length: 24 }, (_, i) => [
          74.797 - i * 0.018,
          34.083 - i * 0.0015,
        ]);
        return new Response(
          JSON.stringify({
            code: 'Ok',
            routes: [{ distance: 51400, duration: 5400, geometry: { coordinates: coords } }],
          }),
          { status: 200 },
        );
      }
      if (target.includes('api.open-meteo.com/v1/elevation')) {
        const latCount = new URL(target).searchParams.get('latitude')!.split(',').length;
        const elevations = Array.from({ length: latCount }, (_, i) =>
          i === 12 ? 3240 : 1585 + i * 52,
        );
        return new Response(JSON.stringify({ elevation: elevations }), { status: 200 });
      }
      if (target.includes('api.open-meteo.com/v1/forecast')) {
        const lats = new URL(target).searchParams.get('latitude')!.split(',').map(Number);
        const lons = new URL(target).searchParams.get('longitude')!.split(',').map(Number);
        const elevs = new URL(target).searchParams.get('elevation')!.split(',').map(Number);
        return new Response(
          JSON.stringify(
            lats.map((lat, i) => makeHourlyBlock(lat, lons[i]!, elevs[i]!, elevs[i]! > 2500)),
          ),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const res = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/plan',
        query: {},
        headers: {},
        body: {
          origin: SRINAGAR,
          destination: GULMARG,
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: 9,
        },
        clientIp: '127.0.0.1',
      },
      makeDeps(fetchFn),
    );

    expect(res.statusCode).toBe(200);
    const data = res.body as CustomRoutePlanResponse;
    expect(data.routingSource).toBe('OSRM');
    expect(data.corridor.checkpoints.length).toBeGreaterThanOrEqual(4);
    expect(data.corridor.checkpoints.some((c) => c.elevationM === 3240)).toBe(true);
    expect(data.evaluation.corridorId).toBe(data.corridor.id);
    expect(data.evaluation.verdict).toBe('DO_NOT_CROSS');
  });

  it('falls back to GEODESIC_FALLBACK when OSRM times out or returns HTTP 502', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.includes('router.project-osrm.org')) {
        return new Response('Bad Gateway', { status: 502 });
      }
      if (target.includes('api.open-meteo.com/v1/elevation')) {
        const latCount = new URL(target).searchParams.get('latitude')!.split(',').length;
        return new Response(JSON.stringify({ elevation: Array(latCount).fill(2100) }), {
          status: 200,
        });
      }
      if (target.includes('api.open-meteo.com/v1/forecast')) {
        const lats = new URL(target).searchParams.get('latitude')!.split(',').map(Number);
        const lons = new URL(target).searchParams.get('longitude')!.split(',').map(Number);
        const elevs = new URL(target).searchParams.get('elevation')!.split(',').map(Number);
        return new Response(
          JSON.stringify(lats.map((lat, i) => makeHourlyBlock(lat, lons[i]!, elevs[i]!, false))),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const res = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/plan',
        query: {},
        headers: {},
        body: {
          origin: SRINAGAR,
          destination: GULMARG,
          vehicle: 'AWD_4X4',
          snowChains: true,
          departHourIst: 10,
        },
        clientIp: '127.0.0.1',
      },
      makeDeps(fetchFn),
    );

    expect(res.statusCode).toBe(200);
    const data = res.body as CustomRoutePlanResponse;
    expect(data.routingSource).toBe('GEODESIC_FALLBACK');
    expect(data.totalDistanceKm).toBeGreaterThan(45);
    expect(data.evaluation.verdict).toBe('GO');
  });

  it('rejects invalid /routes/plan payloads with HTTP 400', async () => {
    const res = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/plan',
        query: {},
        headers: {},
        body: { origin: SRINAGAR, departHourIst: 25 },
        clientIp: '127.0.0.1',
      },
      makeDeps(vi.fn<typeof fetch>()),
    );
    expect(res.statusCode).toBe(400);
  });

  it('enforces live AWS Cedar FORBID policy on custom routes via POST /routes/advise', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.includes('router.project-osrm.org')) {
        return new Response('fail', { status: 503 });
      }
      if (target.includes('api.open-meteo.com/v1/elevation')) {
        const latCount = new URL(target).searchParams.get('latitude')!.split(',').length;
        return new Response(JSON.stringify({ elevation: Array(latCount).fill(2900) }), {
          status: 200,
        });
      }
      if (target.includes('api.open-meteo.com/v1/forecast')) {
        const lats = new URL(target).searchParams.get('latitude')!.split(',').map(Number);
        const lons = new URL(target).searchParams.get('longitude')!.split(',').map(Number);
        const elevs = new URL(target).searchParams.get('elevation')!.split(',').map(Number);
        return new Response(
          JSON.stringify(lats.map((lat, i) => makeHourlyBlock(lat, lons[i]!, elevs[i]!, true))),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const deps = makeDeps(fetchFn);
    const planRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/plan',
        query: {},
        headers: {},
        body: {
          origin: SRINAGAR,
          destination: GULMARG,
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: 15,
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    const plan = planRes.body as CustomRoutePlanResponse;

    const adviseRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/advise',
        query: {},
        headers: {},
        body: {
          question: 'Can I drive my 2WD hatchback to Gulmarg at 3 PM?',
          corridor: plan.corridor,
          evaluation: plan.evaluation,
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(adviseRes.statusCode).toBe(200);
    const advice = adviseRes.body as AdvisorResponse;
    expect(advice.corridorId).toBe(plan.corridor.id);
    expect(
      advice.cedarAudit.some((e) => e.action === 'recommend_crossing' && e.decision === 'DENY'),
    ).toBe(true);
  });

  it('rejects /routes/advise when evaluation corridorId mismatches corridor definition', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.includes('router.project-osrm.org')) return new Response('fail', { status: 503 });
      if (target.includes('api.open-meteo.com/v1/elevation')) {
        const latCount = new URL(target).searchParams.get('latitude')!.split(',').length;
        return new Response(JSON.stringify({ elevation: Array(latCount).fill(2100) }), {
          status: 200,
        });
      }
      if (target.includes('api.open-meteo.com/v1/forecast')) {
        const lats = new URL(target).searchParams.get('latitude')!.split(',').map(Number);
        const lons = new URL(target).searchParams.get('longitude')!.split(',').map(Number);
        const elevs = new URL(target).searchParams.get('elevation')!.split(',').map(Number);
        return new Response(
          JSON.stringify(lats.map((lat, i) => makeHourlyBlock(lat, lons[i]!, elevs[i]!, false))),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const deps = makeDeps(fetchFn);
    const planRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/plan',
        query: {},
        headers: {},
        body: {
          origin: SRINAGAR,
          destination: GULMARG,
          vehicle: '2WD_SUV',
          snowChains: false,
          departHourIst: 9,
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    const plan = planRes.body as CustomRoutePlanResponse;

    const badRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/routes/advise',
        query: {},
        headers: {},
        body: {
          question: 'Safe to go?',
          corridor: plan.corridor,
          evaluation: { ...plan.evaluation, corridorId: 'wrong-id' },
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    expect(badRes.statusCode).toBe(400);
  });
});
