import { JEWEL_STOPS, PRESETS } from '@iterra/shared';
import { describe, expect, it } from 'vitest';
import { PALETTES } from './palettes';

describe('shared presets stay in step with engine palettes', () => {
  it('the default jewel stops match the engine', () => {
    expect(JEWEL_STOPS).toEqual(PALETTES['jewel']!.stops);
  });

  it.each(PRESETS.map((p) => [p.id, p] as const))('%s carries the stops of an engine palette', (_id, p) => {
    const def = PALETTES[p.spec.color.paletteId];
    expect(def, `unknown palette ${p.spec.color.paletteId}`).toBeDefined();
    expect(p.spec.color.stops).toEqual(def!.stops);
  });

  it('Pro palettes appear only on Pro presets', () => {
    for (const p of PRESETS) {
      if (p.tier === 'free') expect(PALETTES[p.spec.color.paletteId]!.tier, p.id).toBe('free');
    }
  });
});
