/**
 * Regenerates the golden reference images. Run only when a rendering change is
 * intended, look at every PNG before committing, and say why in the commit:
 *   pnpm --filter @iterra/engine golden
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { viewToViewport } from '../src/core/viewport.ts';
import { renderEscapeRGBA } from '../src/render/cpu/escape-kernel.ts';
import { GOLDEN_CASES, GOLDEN_SIZE } from '../src/render/golden-cases.ts';

const dir = new URL('../tests/fixtures/golden/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [name, spec] of Object.entries(GOLDEN_CASES)) {
  const png = new PNG({ width: GOLDEN_SIZE, height: GOLDEN_SIZE });
  const out = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length);
  renderEscapeRGBA(spec, viewToViewport(spec.view, GOLDEN_SIZE, GOLDEN_SIZE), 0, GOLDEN_SIZE, out);
  writeFileSync(new URL(`${name}.png`, dir), PNG.sync.write(png, { colorType: 6 }));
  console.log(`wrote ${name}.png`);
}
