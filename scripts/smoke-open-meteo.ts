interface CheckpointSpec {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly elevation: number;
}

const CHECKPOINTS: readonly CheckpointSpec[] = [
  { name: 'Manali', latitude: 32.2432, longitude: 77.1892, elevation: 2050 },
  { name: 'Solang', latitude: 32.3164, longitude: 77.1578, elevation: 2560 },
  { name: 'Atal Tunnel South Portal', latitude: 32.3716, longitude: 77.1553, elevation: 3060 },
  { name: 'Sissu', latitude: 32.4785, longitude: 77.1292, elevation: 3120 },
];

const HOURLY_FIELDS = [
  'temperature_2m',
  'dew_point_2m',
  'soil_temperature_0cm',
  'snowfall',
  'snow_depth',
  'precipitation',
  'freezing_level_height',
  'visibility',
  'wind_speed_10m',
  'is_day',
] as const;

type HourlyField = (typeof HOURLY_FIELDS)[number];

interface OpenMeteoHourly {
  time: string[];
  temperature_2m?: Array<number | null>;
  dew_point_2m?: Array<number | null>;
  soil_temperature_0cm?: Array<number | null>;
  snowfall?: Array<number | null>;
  snow_depth?: Array<number | null>;
  precipitation?: Array<number | null>;
  freezing_level_height?: Array<number | null>;
  visibility?: Array<number | null>;
  wind_speed_10m?: Array<number | null>;
  is_day?: Array<number | null>;
}

interface OpenMeteoLocationResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  hourly?: OpenMeteoHourly;
}

function currentIstHourKey(now: Date): string {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:00`;
}

async function main(): Promise<void> {
  const params = new URLSearchParams({
    latitude: CHECKPOINTS.map((c) => c.latitude).join(','),
    longitude: CHECKPOINTS.map((c) => c.longitude).join(','),
    elevation: CHECKPOINTS.map((c) => c.elevation).join(','),
    hourly: HOURLY_FIELDS.join(','),
    past_days: '2',
    forecast_days: '3',
    timezone: 'Asia/Kolkata',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });

  if (!response.ok) {
    console.error(`Open-Meteo HTTP error: ${response.status} ${response.statusText}`);
    process.exit(1);
  }

  const raw: unknown = await response.json();
  if (!Array.isArray(raw) || raw.length !== CHECKPOINTS.length) {
    console.error(
      `Expected ${CHECKPOINTS.length} checkpoint entries, got ${Array.isArray(raw) ? raw.length : typeof raw}`,
    );
    process.exit(1);
  }

  const locations = raw as OpenMeteoLocationResponse[];
  const targetHour = currentIstHourKey(new Date());
  let hasError = false;

  console.log(`Open-Meteo Smoke Check (IST target hour: ${targetHour})`);
  console.log(
    'Checkpoint                 | Elev(m) | Slot IST         | Temp(C) | FreezeLvl(m) | Snow(cm) | NonNull Fields',
  );
  console.log(
    '---------------------------+---------+------------------+---------+--------------+----------+---------------',
  );

  for (let i = 0; i < CHECKPOINTS.length; i++) {
    const spec = CHECKPOINTS[i]!;
    const loc = locations[i]!;
    const hourly = loc.hourly;

    if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) {
      console.error(`Missing hourly.time array for ${spec.name}`);
      hasError = true;
      continue;
    }

    const totalSteps = hourly.time.length;
    let allFieldsPresent = true;
    let totalNulls = 0;

    for (const field of HOURLY_FIELDS) {
      const arr = hourly[field as HourlyField];
      if (!Array.isArray(arr) || arr.length !== totalSteps) {
        console.error(`Field ${field} missing or length mismatch for ${spec.name}`);
        allFieldsPresent = false;
        hasError = true;
        continue;
      }
      const nulls = arr.filter((v) => v === null || v === undefined).length;
      if (nulls === totalSteps) {
        console.error(`Field ${field} is 100% null for ${spec.name}`);
        hasError = true;
      }
      totalNulls += nulls;
    }

    let idx = hourly.time.indexOf(targetHour);
    if (idx < 0) {
      idx = Math.min(Math.floor(totalSteps / 2), totalSteps - 1);
    }

    const slot = hourly.time[idx] ?? 'N/A';
    const temp = hourly.temperature_2m?.[idx];
    const freeze = hourly.freezing_level_height?.[idx];
    const snow = hourly.snowfall?.[idx];
    const freshness = allFieldsPresent ? `10/10 (${totalNulls} nulls)` : 'INCOMPLETE';

    console.log(
      `${spec.name.padEnd(26)} | ${String(loc.elevation).padStart(7)} | ${slot.padEnd(16)} | ${String(temp ?? 'null').padStart(7)} | ${String(freeze ?? 'null').padStart(12)} | ${String(snow ?? 'null').padStart(8)} | ${freshness}`,
    );
  }

  if (hasError) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
