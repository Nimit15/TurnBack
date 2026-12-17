import type { CorridorCheckpoint, HourlyWeatherPoint, SurfaceHazard } from '@turnback/contracts';
import { computeRollingStats, type RollingWindowStats } from './rollingWindow.js';

export interface CheckpointPhysicsScore {
  checkpointId: string;
  timeIst: string;
  riskScore: number;
  surfaceHazard: SurfaceHazard;
  blackIceLikely: boolean;
  aboveFreezingLevel: boolean;
  reasons: string[];
}

function scoreMoistureAndSnow(point: HourlyWeatherPoint, stats: RollingWindowStats): number {
  let score = 0;
  if (point.snowDepthM >= 0.1 || stats.prior24hSnowfallCm >= 3.0) {
    score = 24;
  } else if (point.snowDepthM >= 0.02 || stats.prior24hSnowfallCm >= 0.5) {
    score = 18;
  } else if (
    stats.prior24hPrecipMm >= 1.0 ||
    stats.prior24hSnowfallCm >= 0.1 ||
    point.snowDepthM >= 0.005
  ) {
    score = 12;
  } else if (
    point.precipitationMm >= 0.2 ||
    stats.prior24hPrecipMm >= 0.2 ||
    point.snowfallCm > 0
  ) {
    score = 8;
  }

  if (score > 0 && stats.prior24hMaxTempC > 0.5) {
    score += 6;
  }

  return Math.min(30, score);
}

function scoreSurfaceFreeze(
  checkpoint: CorridorCheckpoint,
  point: HourlyWeatherPoint,
  aboveFreezingLevel: boolean,
): number {
  if (point.soilTemperature0cm > 0.5 && !aboveFreezingLevel) {
    return 0;
  }

  let soilScore = 0;
  if (point.soilTemperature0cm <= -5.0) {
    soilScore = 22;
  } else if (point.soilTemperature0cm <= -2.0) {
    soilScore = 18;
  } else if (point.soilTemperature0cm <= 0.5) {
    soilScore = 14;
  } else if (point.soilTemperature0cm <= 2.0 && point.temperature2m <= 0.5) {
    soilScore = 8;
  }

  let altitudeScore = 0;
  if (checkpoint.elevationM >= point.freezingLevelHeightM) {
    altitudeScore = 13;
  } else if (aboveFreezingLevel) {
    altitudeScore = 8;
  }

  return Math.min(35, soilScore + altitudeScore);
}

function scoreActiveHazard(point: HourlyWeatherPoint): number {
  let score = 0;

  if (point.snowfallCm >= 1.5) {
    score += 14;
  } else if (point.snowfallCm >= 0.3) {
    score += 9;
  } else if (point.snowfallCm > 0) {
    score += 4;
  }

  if (point.visibilityM < 500) {
    score += 10;
  } else if (point.visibilityM < 1000) {
    score += 6;
  } else if (point.visibilityM < 2500) {
    score += 3;
  }

  const dewSpread = point.temperature2m - point.dewPoint2m;
  if (point.isDay === 0 && dewSpread <= 1.5 && point.soilTemperature0cm <= 1.5) {
    score += 6;
  }

  if (point.windSpeed10mKmh >= 35 && (point.snowfallCm > 0 || point.snowDepthM >= 0.02)) {
    score += 5;
  }

  return Math.min(25, score);
}

export function evaluateCheckpointHour(
  checkpoint: CorridorCheckpoint,
  series: readonly HourlyWeatherPoint[],
  index: number,
): CheckpointPhysicsScore {
  const point = series[index];
  if (!point) {
    throw new Error(`Missing hourly point at index ${index} for checkpoint ${checkpoint.id}`);
  }

  const stats = computeRollingStats(series, index);
  const aboveFreezingLevel = checkpoint.elevationM >= point.freezingLevelHeightM - 150;
  const reasons: string[] = [];

  const isDryColdControl =
    stats.prior48hSnowfallCm === 0 &&
    stats.prior48hPrecipMm < 0.2 &&
    point.snowDepthM < 0.005 &&
    point.visibilityM >= 5000;

  const hasMoistureOrSnow =
    stats.prior24hSnowfallCm >= 0.1 ||
    stats.prior24hPrecipMm >= 0.2 ||
    point.snowDepthM >= 0.005 ||
    point.snowfallCm > 0 ||
    point.precipitationMm >= 0.2;

  const hasSnowpack = point.snowDepthM >= 0.02 || stats.prior36hSnowfallCm >= 0.5;

  const moistureScore = scoreMoistureAndSnow(point, stats);
  const freezeScore = scoreSurfaceFreeze(checkpoint, point, aboveFreezingLevel);
  const activeScore = scoreActiveHazard(point);

  if (isDryColdControl) {
    const capped = Math.min(22, Math.round(freezeScore * 0.4 + activeScore));
    if (point.soilTemperature0cm <= 0.5) {
      reasons.push(
        `Dry sub-freezing road at ${checkpoint.name} (${point.soilTemperature0cm.toFixed(1)}°C soil, 0 cm 48h snow/rain)`,
      );
    } else {
      reasons.push(`Dry road surface at ${checkpoint.name} (${point.temperature2m.toFixed(1)}°C)`);
    }
    return {
      checkpointId: checkpoint.id,
      timeIst: point.timeIst,
      riskScore: Math.max(0, Math.min(100, capped)),
      surfaceHazard: 'DRY',
      blackIceLikely: false,
      aboveFreezingLevel,
      reasons,
    };
  }

  const meltRefreeze =
    stats.prior24hMaxTempC > 0.5 && hasMoistureOrSnow && point.soilTemperature0cm <= 0.5;
  const persistentHardSnowpack = point.soilTemperature0cm <= -3.0 && hasSnowpack;

  let regimeBonus = 0;
  let blackIceLikely = false;
  let surfaceHazard: SurfaceHazard = 'DRY';

  if (meltRefreeze) {
    regimeBonus = 20;
    blackIceLikely = true;
    surfaceHazard = 'MELT_REFREEZE_BLACK_ICE';
    reasons.push(
      `Melt-refreeze black ice risk at ${checkpoint.name}: prior thaw (${stats.prior24hMaxTempC.toFixed(1)}°C) refreezing at ${point.soilTemperature0cm.toFixed(1)}°C soil`,
    );
  } else if (persistentHardSnowpack) {
    regimeBonus = 18;
    blackIceLikely = true;
    surfaceHazard = 'HARD_SNOWPACK_ICE';
    reasons.push(
      `Persistent sub-zero snowpack/hard ice at ${checkpoint.name} (soil ${point.soilTemperature0cm.toFixed(1)}°C, snow depth ${(point.snowDepthM * 100).toFixed(0)} cm)`,
    );
  } else if (hasMoistureOrSnow && (point.temperature2m <= 2.5 || point.soilTemperature0cm <= 1.0)) {
    surfaceHazard = 'WET_SLIPPERY';
    reasons.push(
      `Wet/slushy cold pavement at ${checkpoint.name} (${point.temperature2m.toFixed(1)}°C air, ${point.soilTemperature0cm.toFixed(1)}°C soil)`,
    );
  }

  if (point.snowfallCm >= 1.0 && point.visibilityM < 1000) {
    surfaceHazard = 'HEAVY_SNOW_LOW_VIS';
  } else if (point.snowfallCm >= 2.0) {
    surfaceHazard = 'HEAVY_SNOW_LOW_VIS';
  }

  if (point.snowfallCm >= 0.3) {
    reasons.push(`Active snowfall ${point.snowfallCm.toFixed(1)} cm/hr at ${checkpoint.name}`);
  }
  if (point.visibilityM < 1000) {
    reasons.push(`Low visibility (${Math.round(point.visibilityM)} m) at ${checkpoint.name}`);
  }
  if (aboveFreezingLevel) {
    reasons.push(
      `${checkpoint.name} (${checkpoint.elevationM} m) is near/above freezing level (${Math.round(point.freezingLevelHeightM)} m)`,
    );
  }
  if (
    point.isDay === 0 &&
    point.temperature2m - point.dewPoint2m <= 1.5 &&
    point.soilTemperature0cm <= 1.5
  ) {
    reasons.push(`Post-sunset frost condensation risk at ${checkpoint.name}`);
  }

  if (reasons.length === 0) {
    reasons.push(`Passable conditions at ${checkpoint.name} (${point.temperature2m.toFixed(1)}°C)`);
  }

  const rawScore = moistureScore + freezeScore + regimeBonus + activeScore;
  const riskScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    checkpointId: checkpoint.id,
    timeIst: point.timeIst,
    riskScore,
    surfaceHazard,
    blackIceLikely,
    aboveFreezingLevel,
    reasons,
  };
}
