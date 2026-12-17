import { describe, expect, it } from 'vitest';
import { CORE_WORKSPACE_READY } from '../index.js';

describe('core workspace baseline', () => {
  it('exposes the deterministic workspace sentinel', () => {
    expect(CORE_WORKSPACE_READY).toBe(true);
  });
});
