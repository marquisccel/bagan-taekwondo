import { describe, expect, it } from 'vitest';

import { compareCategoriesByWeightClass } from './category-order.js';

const cat = (gender: 'MALE' | 'FEMALE', division: string, weight: string, discipline = 'KYORUGI') => ({
  gender,
  categoryKey: `K|STREAM=SEMI_PRESTASI|DISCIPLINE=${discipline}|AGE_DIVISION=${division}|GENDER=${gender}|WEIGHT_CLASS=${weight}`,
});

const sorted = (list: ReturnType<typeof cat>[]) =>
  [...list].sort(compareCategoriesByWeightClass).map((c) => {
    const m = /GENDER=(\w+)\|WEIGHT_CLASS=(\S+)/.exec(c.categoryKey);
    const d = /AGE_DIVISION=(\w+)/.exec(c.categoryKey);
    return `${m?.[1]}:${d?.[1]}:${m?.[2]}`;
  });

describe('compareCategoriesByWeightClass', () => {
  it('orders by division first, then Putra before Putri inside each division, then weight', () => {
    expect(
      sorted([
        cat('FEMALE', 'CADET', '-29'),
        cat('MALE', 'CADET', '-65'),
        cat('FEMALE', 'PRA_CADET_C', '-34'),
        cat('MALE', 'PRA_CADET_C', '-53'),
        cat('MALE', 'PRA_CADET_C', '-34'),
      ]),
    ).toEqual([
      'MALE:PRA_CADET_C:-34',
      'MALE:PRA_CADET_C:-53',
      'FEMALE:PRA_CADET_C:-34',
      'MALE:CADET:-65',
      'FEMALE:CADET:-29',
    ]);
  });

  it('orders age divisions Pra Cadet A, B, C, Cadet, Junior, Senior inside one gender and discipline', () => {
    const shuffled = ['SENIOR', 'CADET', 'PRA_CADET_C', 'JUNIOR', 'PRA_CADET_A', 'PRA_CADET_B'].map((d) =>
      cat('MALE', d, '-40'),
    );
    expect(sorted(shuffled).map((s) => s.split(':')[1])).toEqual([
      'PRA_CADET_A',
      'PRA_CADET_B',
      'PRA_CADET_C',
      'CADET',
      'JUNIOR',
      'SENIOR',
    ]);
  });

  it('orders weight classes ascending inside a division, Under before Over at the same boundary', () => {
    expect(
      sorted([cat('MALE', 'JUNIOR', '+78'), cat('MALE', 'JUNIOR', '-78'), cat('MALE', 'JUNIOR', '-45')]),
    ).toEqual(['MALE:JUNIOR:-45', 'MALE:JUNIOR:-78', 'MALE:JUNIOR:+78']);
  });

  it('keeps the same weight in different divisions apart by division, not by input order', () => {
    expect(sorted([cat('FEMALE', 'SENIOR', '-46'), cat('FEMALE', 'JUNIOR', '-46')])).toEqual([
      'FEMALE:JUNIOR:-46',
      'FEMALE:SENIOR:-46',
    ]);
  });

  it('is deterministic whatever order the categories arrive in', () => {
    const list = [
      cat('FEMALE', 'CADET', '-29'),
      cat('MALE', 'PRA_CADET_A', '-18'),
      cat('MALE', 'JUNIOR', '-45'),
      cat('FEMALE', 'SENIOR', '+73'),
    ];
    expect(sorted(list)).toEqual(sorted([...list].reverse()));
  });
});
