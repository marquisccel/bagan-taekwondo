import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { RuleSet } from './schema.js';

const rs = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../fixtures/rulesets/piala-gubernur-2026.provisional.json', import.meta.url),
    ),
    'utf-8',
  ),
) as RuleSet;

const codes = (division: string, gender: string): string[] =>
  rs.weightClassTables
    .find((t) => t.stream === 'SEMI_PRESTASI' && t.ageDivisionCode === division && t.gender === gender)
    ?.classes.map((c) => c.code) ?? [];

/** The committee's official semi-prestasi tables (QA audit 2026-12): every Under class of a division
 * plus its Over class, including classes nobody happened to register in 2026. */
describe('semi-prestasi weight class tables', () => {
  it.each([
    [
      'PRA_CADET_A',
      'MALE',
      ['-18', '-20', '-22', '-24', '-26', '-28', '-30', '-33', '-36', '-39', '-42', '-45', '+45'],
    ],
    [
      'PRA_CADET_A',
      'FEMALE',
      ['-18', '-20', '-22', '-24', '-26', '-28', '-30', '-33', '-36', '-39', '-42', '-45', '+45'],
    ],
    [
      'PRA_CADET_B',
      'MALE',
      ['-20', '-22', '-24', '-26', '-28', '-30', '-33', '-36', '-39', '-42', '-45', '+45'],
    ],
    [
      'PRA_CADET_B',
      'FEMALE',
      ['-20', '-22', '-24', '-26', '-28', '-30', '-33', '-36', '-39', '-42', '-45', '+45'],
    ],
    ['PRA_CADET_C', 'MALE', ['-20', '-23', '-26', '-30', '-34', '-38', '-43', '-48', '-53', '+53']],
    ['PRA_CADET_C', 'FEMALE', ['-20', '-23', '-26', '-30', '-34', '-38', '-43', '-48', '-53', '+53']],
    ['CADET', 'MALE', ['-33', '-37', '-41', '-45', '-49', '-53', '-57', '-61', '-65', '+65']],
    ['CADET', 'FEMALE', ['-29', '-33', '-37', '-41', '-44', '-47', '-51', '-55', '-59', '+59']],
    ['JUNIOR', 'MALE', ['-45', '-48', '-51', '-55', '-59', '-63', '-68', '-73', '-78', '+78']],
    ['JUNIOR', 'FEMALE', ['-42', '-44', '-46', '-49', '-52', '-55', '-59', '-63', '-68', '+68']],
    ['SENIOR', 'MALE', ['-54', '-58', '-63', '-68', '-74', '-80', '-87', '+87']],
    ['SENIOR', 'FEMALE', ['-46', '-49', '-53', '-57', '-62', '-67', '-73', '+73']],
  ] as const)('%s %s has exactly the committee classes', (division, gender, expected) => {
    expect(codes(division, gender)).toEqual([...expected]);
  });

  it('every table is contiguous: each lower bound equals the previous upper bound, Over starts where Under ends', () => {
    for (const t of rs.weightClassTables.filter((x) => x.stream === 'SEMI_PRESTASI')) {
      let prev: number | null = null;
      for (const c of t.classes) {
        expect(c.lowerExclusiveG).toBe(prev);
        prev = c.upperInclusiveG ?? c.lowerExclusiveG;
      }
    }
  });
});
