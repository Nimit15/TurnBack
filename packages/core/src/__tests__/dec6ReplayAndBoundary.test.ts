import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEC6_ATAL_REPLAY_NOW_UTC,
  DEC6_ATAL_REPLAY_SNAPSHOT,
  evaluateCorridor,
  requireCorridorById,
} from '../index.js';

function collectNonTestTsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (entry === '__tests__') {
      continue;
    }
    if (statSync(fullPath).isDirectory()) {
      files.push(...collectNonTestTsFiles(fullPath));
    } else if (entry.endsWith('.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Dec 6 Atal Tunnel historical replay & package purity boundary', () => {
  it('models 48-hour historical replay with morning thaw and afternoon black ice', () => {
    expect(DEC6_ATAL_REPLAY_SNAPSHOT.isHistoricalReplay).toBe(true);
    expect(DEC6_ATAL_REPLAY_SNAPSHOT.checkpoints['sissu']).toHaveLength(48);

    const corridor = requireCorridorById('manali-sissu');

    // 2WD_HATCH departing at 09:00 gets an afternoon Turn-Back deadline
    const hatchMorning = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-06T09:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });
    expect(hatchMorning.isHistoricalReplay).toBe(true);
    expect(['GO', 'CAUTION']).toContain(hatchMorning.verdict);
    expect(hatchMorning.turnBackTimeIst).toBe('2026-12-06T12:15');
    expect(hatchMorning.safeAlternative).not.toBeNull();

    // 2WD_HATCH departing at 15:00 hits DO_NOT_CROSS with null Turn-Back Time
    const hatchAfternoon = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-06T15:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });
    expect(['4X4_ONLY', 'DO_NOT_CROSS']).toContain(hatchAfternoon.verdict);
    expect(hatchAfternoon.turnBackTimeIst).toBeNull();
    expect(hatchAfternoon.safeAlternative).not.toBeNull();
    expect(['manali', 'solang-valley']).toContain(hatchAfternoon.safeAlternative!.checkpointId);

    // AWD_4X4 departing at 09:00 gets a significantly wider Turn-Back window
    const awdMorning = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: 'AWD_4X4',
      snowChains: false,
      departHourIst: '2026-12-06T09:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });
    expect(awdMorning.verdict).toBe('GO');
    expect(awdMorning.turnBackTimeIst).not.toBeNull();
    expect(awdMorning.turnBackTimeIst! > hatchMorning.turnBackTimeIst!).toBe(true);

    // AWD_4X4 departing at 15:00 on Dec 6 Replay: departure is CAUTION/4X4_ONLY, turnBackTimeIst is null with buffer explanation
    const awdAfternoon = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: 'AWD_4X4',
      snowChains: false,
      departHourIst: '2026-12-06T15:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });
    expect(['CAUTION', '4X4_ONLY']).toContain(awdAfternoon.verdict);
    expect(awdAfternoon.turnBackTimeIst).toBeNull();
    expect(awdAfternoon.turnBackSummaryEn.toLowerCase()).toContain('insufficient descent buffer');
    expect(awdAfternoon.safeAlternative).not.toBeNull();
  });

  it('enforces zero network, AWS SDK, Strands, or Node I/O imports inside packages/core/src', () => {
    const coreSrcDir = join(import.meta.dirname, '..');
    const sourceFiles = collectNonTestTsFiles(coreSrcDir);
    expect(sourceFiles.length).toBeGreaterThanOrEqual(7);

    const forbiddenPatterns = [
      /@aws-sdk/i,
      /@strands-agents/i,
      /\bfetch\s*\(/,
      /node:fs/,
      /node:http/,
      /node:https/,
    ];

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `Forbidden import/call ${pattern} in ${filePath}`).not.toMatch(pattern);
      }
    }
  });
});
