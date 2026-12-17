import { CorridorDefinitionSchema, type CorridorDefinition } from '@turnback/contracts';
import { UTTARAKHAND_SIKKIM_CORRIDORS } from './corridorsEastWest.js';
import { HIMACHAL_CORRIDORS } from './corridorsHimachal.js';

export const CORRIDORS: readonly CorridorDefinition[] = [
  ...HIMACHAL_CORRIDORS,
  ...UTTARAKHAND_SIKKIM_CORRIDORS,
].map((corridor) => CorridorDefinitionSchema.parse(corridor));

const CORRIDOR_MAP = new Map<string, CorridorDefinition>(CORRIDORS.map((c) => [c.id, c]));

export function listCorridors(): readonly CorridorDefinition[] {
  return CORRIDORS;
}

export function getCorridorById(corridorId: string): CorridorDefinition | undefined {
  return CORRIDOR_MAP.get(corridorId);
}

export function requireCorridorById(corridorId: string): CorridorDefinition {
  const found = CORRIDOR_MAP.get(corridorId);
  if (!found) {
    throw new Error(`Unknown corridorId: ${corridorId}`);
  }
  return found;
}
