import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('tema', () => {
  it('define --accent-500 como naranja #FF8000', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8');
    expect(css).toMatch(/--accent-500:\s*#FF8000/i);
  });
});
