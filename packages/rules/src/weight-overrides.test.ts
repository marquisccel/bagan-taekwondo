import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ruleSetSchema } from './schema.js';
import {
  applyWeightClassOverrides,
  parseUnderLimitsText,
  parseWeightClassOverrides,
  underLimitsKg,
  validateUnderLimits,
} from './weight-overrides.js';

const ruleSet = ruleSetSchema.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL('../../../fixtures/rulesets/piala-gubernur-2026.provisional.json', import.meta.url),
      ),
      'utf-8',
    ),
  ),
);
const KEY = 'SEMI_PRESTASI|JUNIOR|FEMALE';

describe('weight-class overrides', () => {
  it('rebuilds one table from Under limits and adds the Over class; other tables are untouched', () => {
    const out = applyWeightClassOverrides(ruleSet, { [KEY]: [40, 44, 50] });
    const t = out.weightClassTables.find(
      (x) => x.stream === 'SEMI_PRESTASI' && x.ageDivisionCode === 'JUNIOR' && x.gender === 'FEMALE',
    )!;
    expect(t.classes.map((c) => c.code)).toEqual(['-40', '-44', '-50', '+50']);
    expect(t.classes[1]).toMatchObject({ lowerExclusiveG: 40000, upperInclusiveG: 44000 });
    expect(t.classes[3]).toMatchObject({ lowerExclusiveG: 50000, upperInclusiveG: null });
    expect(out.weightClassTables.filter((x) => x !== t)).toEqual(
      ruleSet.weightClassTables.filter(
        (x) => !(x.ageDivisionCode === 'JUNIOR' && x.gender === 'FEMALE' && x.stream === 'SEMI_PRESTASI'),
      ),
    );
    expect(ruleSetSchema.safeParse(out).success).toBe(true);
  });

  it('is the identity without overrides', () => {
    expect(applyWeightClassOverrides(ruleSet, {})).toBe(ruleSet);
  });

  it('reads the Under limits of a table back', () => {
    const t = ruleSet.weightClassTables.find(
      (x) => x.stream === 'SEMI_PRESTASI' && x.ageDivisionCode === 'SENIOR' && x.gender === 'MALE',
    )!;
    expect(underLimitsKg(t.classes)).toEqual([54, 58, 63, 68, 74, 80, 87]);
  });

  it('rejects descending, duplicate, empty and non-integer lists, and unknown tables', () => {
    expect(validateUnderLimits([40, 40])).not.toEqual([]);
    expect(validateUnderLimits([44, 40])).not.toEqual([]);
    expect(validateUnderLimits([])).not.toEqual([]);
    expect(validateUnderLimits([40.5])).not.toEqual([]);
    expect(validateUnderLimits([40, 44])).toEqual([]);
    expect(() => parseWeightClassOverrides({ 'NOPE|X|MALE': [40] }, ruleSet)).toThrow(/tidak dikenal/);
    expect(() => parseWeightClassOverrides({ [KEY]: [44, 40] }, ruleSet)).toThrow(/urut naik/);
    expect(parseWeightClassOverrides({ [KEY]: [40, 44] }, ruleSet)).toEqual({ [KEY]: [40, 44] });
  });

  it('parses a typed list and ignores the Over class and the word Under', () => {
    expect(parseUnderLimitsText('Under 18, 20; 22 kg\nOver 45')).toEqual([18, 20, 22]);
    expect(parseUnderLimitsText('')).toEqual([]);
  });
});
