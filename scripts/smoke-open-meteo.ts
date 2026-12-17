import type { CorridorDefinition } from '@turnback/contracts';
import {
  CORRIDORS,
  OPEN_METEO_HOURLY_FIELDS,
  countNullFieldsInOpenMeteoResponse,
  evaluateCorridor,
  parseOpenMeteoSnapshots,
} from '@turnback/core';

function istDateAndHour(now: Date): { dateIst: string; hourIst: string } {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  return {
    dateIst: `${yyyy}-${mm}-${dd}`,
    hourIst: `${yyyy}-${mm}-${dd}T${hh}:00`,
  };
}

async function fetchOpenMeteoBatch(corridors: readonly CorridorDefinition[]): Promise<unknown> {
  const allCheckpoints = corridors.flatMap((c) => c.checkpoints);
  const params = new URLSearchParams({
    latitude: allCheckpoints.map((c) => c.latitude).join(','),
    longitude: allCheckpoints.map((c) => c.longitude).join(','),
    elevation: allCheckpoints.map((c) => c.elevationM).join(','),
    hourly: OPEN_METEO_HOURLY_FIELDS.join(','),
    past_days: '2',
    forecast_days: '3',
    timezone: 'Asia/Kolkata',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status} ${response.statusText}`);
  }
  return response.json();
}

async function main(): Promise<void> {
  const now = new Date();
  const fetchedAtUtc = now.toISOString();
  const { dateIst, hourIst } = istDateAndHour(now);
  const departHourIst = `${dateIst}T09:00`;

  let rawLocations: unknown[];
  let batchMode = 'single 22-checkpoint batch';

  try {
    const raw = await fetchOpenMeteoBatch(CORRIDORS);
    rawLocations = Array.isArray(raw) ? raw : [raw];
  } catch (err) {
    console.warn(
      `Single 22-checkpoint batch failed (${String(err)}); falling back to per-corridor chunking.`,
    );
    batchMode = 'per-corridor chunked fallback';
    rawLocations = [];
    for (const corridor of CORRIDORS) {
      const chunk = await fetchOpenMeteoBatch([corridor]);
      const items = Array.isArray(chunk) ? chunk : [chunk];
      rawLocations.push(...items);
    }
  }

  const nullReport = countNullFieldsInOpenMeteoResponse(rawLocations);
  const snapshots = parseOpenMeteoSnapshots(CORRIDORS, rawLocations, { fetchedAtUtc });

  console.log(
    `TurnBack Live 5-Corridor Open-Meteo Smoke Check (${batchMode}, IST now: ${hourIst}, depart: ${departHourIst})`,
  );
  console.log(
    `Checkpoints: ${nullReport.totalCheckpoints}/22 | DataPoints: ${nullReport.totalDataPoints} | Nulls: ${nullReport.totalNullValues}`,
  );
  console.log(
    'Corridor                         | Checkpoints | Verdict (2WD_HATCH) | PeakRisk | Worst Checkpoint       | Turn-Back (IST) | Safe Alternative',
  );
  console.log(
    '---------------------------------+-------------+---------------------+----------+------------------------+-----------------+------------------------',
  );

  for (let i = 0; i < CORRIDORS.length; i++) {
    const corridor = CORRIDORS[i]!;
    const snapshot = snapshots[i]!;
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst,
      nowUtc: fetchedAtUtc,
    });

    const worstCp = corridor.checkpoints.find((c) => c.id === result.worstCheckpointId);
    const worstLabel = worstCp ? worstCp.name : result.worstCheckpointId;
    const turnBackLabel = result.turnBackTimeIst
      ? result.turnBackTimeIst.slice(11, 16)
      : 'DO NOT PROCEED';
    const altLabel = result.safeAlternative
      ? `${result.safeAlternative.checkpointName} (${result.safeAlternative.elevationM}m)`
      : 'None needed';

    console.log(
      `${corridor.name.padEnd(32)} | ${String(corridor.checkpoints.length).padStart(11)} | ${result.verdict.padEnd(19)} | ${String(result.peakRiskScore).padStart(8)} | ${worstLabel.padEnd(22)} | ${turnBackLabel.padEnd(15)} | ${altLabel}`,
    );
  }

  if (nullReport.totalNullValues > 0 || nullReport.totalCheckpoints !== 22) {
    console.error('Smoke check failed: non-zero nulls or incomplete checkpoint count.');
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
