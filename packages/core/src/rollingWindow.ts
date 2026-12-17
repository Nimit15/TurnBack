import type { HourlyWeatherPoint } from '@turnback/contracts';

export interface RollingWindowStats {
  prior24hSnowfallCm: number;
  prior24hPrecipMm: number;
  prior24hMaxTempC: number;
  prior36hSnowfallCm: number;
  prior48hSnowfallCm: number;
  prior48hPrecipMm: number;
}

export function computeRollingStats(
  series: readonly HourlyWeatherPoint[],
  index: number,
): RollingWindowStats {
  let prior24hSnowfallCm = 0;
  let prior24hPrecipMm = 0;
  let prior24hMaxTempC = -Infinity;
  let prior36hSnowfallCm = 0;
  let prior48hSnowfallCm = 0;
  let prior48hPrecipMm = 0;

  const start48 = Math.max(0, index - 48);
  for (let i = start48; i <= index; i++) {
    const pt = series[i];
    if (!pt) {
      continue;
    }
    const hoursAgo = index - i;
    prior48hSnowfallCm += pt.snowfallCm;
    prior48hPrecipMm += pt.precipitationMm;

    if (hoursAgo <= 36) {
      prior36hSnowfallCm += pt.snowfallCm;
    }
    if (hoursAgo <= 24) {
      prior24hSnowfallCm += pt.snowfallCm;
      prior24hPrecipMm += pt.precipitationMm;
      if (i < index && pt.temperature2m > prior24hMaxTempC) {
        prior24hMaxTempC = pt.temperature2m;
      }
    }
  }

  return {
    prior24hSnowfallCm,
    prior24hPrecipMm,
    prior24hMaxTempC,
    prior36hSnowfallCm,
    prior48hSnowfallCm,
    prior48hPrecipMm,
  };
}
