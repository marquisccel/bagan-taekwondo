import { describe, expect, it } from 'vitest';

import { presentationMatchNumbers } from './compact-bracket-svg.js';

describe('presentationMatchNumbers', () => {
  const nodes = [
    { match: { matchUid: 'c', round: 2, position: 1 } },
    { match: { matchUid: 'b', round: 1, position: 2 } },
    { match: { matchUid: 'a', round: 1, position: 1 } },
  ];

  it('numbers matches round ascending, then position ascending, from 1', () => {
    const numbers = presentationMatchNumbers(nodes);
    expect([numbers.get('a'), numbers.get('b'), numbers.get('c')]).toEqual([1, 2, 3]);
  });

  it('does not depend on the order the nodes arrive in', () => {
    expect([...presentationMatchNumbers([...nodes].reverse())]).toEqual([...presentationMatchNumbers(nodes)]);
  });
});
