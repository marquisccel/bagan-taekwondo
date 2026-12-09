import { describe, expect, it } from 'vitest';

import { resolveMatchNumbers, resolveRevisionNumbers } from './match-numbering.js';

describe('resolveMatchNumbers', () => {
  it('numbers a fresh draw sequentially in canonical order when nothing is manually set', () => {
    const result = resolveMatchNumbers([
      { id: 'b', displayNo: null, order: [0, 0, 1, 2] },
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'c', displayNo: null, order: [0, 0, 2, 1] },
    ]);
    expect(result.get('a')).toBe(1);
    expect(result.get('b')).toBe(2);
    expect(result.get('c')).toBe(3);
  });

  it('keeps a manually-pinned number exactly where the team put it, and never reuses it for another match', () => {
    const result = resolveMatchNumbers([
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'b', displayNo: 1, order: [0, 0, 1, 2] },
      { id: 'c', displayNo: null, order: [0, 0, 2, 1] },
    ]);
    expect(result.get('b')).toBe(1);
    // 1 is taken, so the next auto slot is 2, then 3 -- never a duplicate of the pinned 1.
    expect(result.get('a')).toBe(2);
    expect(result.get('c')).toBe(3);
  });

  it('recomputes automatic numbers around a gap left by a manual number placed later in reading order', () => {
    const result = resolveMatchNumbers([
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'b', displayNo: null, order: [0, 0, 1, 2] },
      { id: 'c', displayNo: 1, order: [0, 0, 2, 1] },
    ]);
    // 'c' reads last but was pinned to 1, so the two unnumbered matches fill 2 and 3 in their order.
    expect(result.get('a')).toBe(2);
    expect(result.get('b')).toBe(3);
    expect(result.get('c')).toBe(1);
  });
});

describe('resolveRevisionNumbers', () => {
  const pools = [
    { id: 'p1', categoryId: 'c1', ordinal: 1, memberCount: 3 },
    { id: 'p2', categoryId: 'c1', ordinal: 2, memberCount: 1 },
    { id: 'p3', categoryId: 'c2', ordinal: 1, memberCount: 4 },
  ];
  const m = (
    id: string,
    poolId: string,
    round: number,
    position: number,
    status = 'PENDING',
    displayNo: number | null = null,
  ) => ({
    id,
    poolId,
    round,
    position,
    status,
    displayNo,
  });
  const matches = [
    m('a', 'p1', 1, 1, 'WALKOVER'),
    m('b', 'p1', 1, 2),
    m('c', 'p1', 2, 1),
    m('d', 'p3', 1, 1),
    m('e', 'p3', 1, 2),
    m('f', 'p3', 2, 1),
  ];

  it('numbers every match in category order: real matches, then the bye, then later rounds; a solo pool gets its own', () => {
    const r = resolveRevisionNumbers(['c1', 'c2'], pools, matches);
    expect([
      r.byMatchId.get('b'),
      r.byMatchId.get('a'),
      r.byMatchId.get('c'),
      r.byPoolId.get('p2'),
      r.byMatchId.get('d'),
    ]).toEqual([1, 2, 3, 4, 5]);
  });

  it('a pool of one participant gets exactly one number even when its only match is a walkover', () => {
    const r = resolveRevisionNumbers(
      ['c1'],
      [{ id: 'p9', categoryId: 'c1', ordinal: 1, memberCount: 1 }],
      [m('w', 'p9', 1, 1, 'WALKOVER')],
    );
    expect(r.byMatchId.size).toBe(0);
    expect(r.byPoolId.get('p9')).toBe(1);
  });

  it('follows the given category order, not the order the pools arrive in', () => {
    const r = resolveRevisionNumbers(['c2', 'c1'], pools, matches);
    expect(r.byMatchId.get('d')).toBe(1);
    expect(r.byMatchId.get('b')).toBe(4);
  });

  it('never changes a number just because the caller only displays a subset of categories', () => {
    const all = resolveRevisionNumbers(['c1', 'c2'], pools, matches);
    expect(all.byMatchId.get('e')).toBe(6);
  });

  it('keeps a number the team pinned and skips it for everyone else', () => {
    const r = resolveRevisionNumbers(['c1', 'c2'], pools, [
      ...matches.slice(0, 4),
      m('e', 'p3', 1, 2, 'PENDING', 1),
      matches[5]!,
    ]);
    expect(r.byMatchId.get('e')).toBe(1);
    expect(r.byMatchId.get('b')).toBe(2);
  });
});
