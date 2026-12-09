/**
 * The printed match number the team sees ("No." on the web bracket, and the number printed on the
 * exported PDF) - always the SAME resolution in both places, since a number that doesn't match
 * between screen and paper is worse than no number at all.
 *
 * A number the team typed manually (`match.display_no`, presentation-only - see
 * packages/db/src/schema/draw.ts) is authoritative and never displaced. Every other match gets the
 * next unused positive integer, walked in the caller's own canonical reading order (category, then
 * pool, then round, then position) so a fresh draw with no manual numbers yet reads top-to-bottom as
 * 1, 2, 3, ... -- "auto-numbered until the team overrides it", not "blank until someone types
 * something". Recomputed fresh every time (never persisted), so if a pool's composition changes
 * (an entry moved or swapped, producing new match rows), the automatic numbers for every
 * still-unedited match simply recompute in the new order; only entries the team explicitly pinned a
 * number to stay exactly where they were pinned.
 */
export interface MatchNumberInput {
  readonly id: string;
  readonly displayNo: number | null;
  /** Canonical reading order key (e.g. [categoryIndex, poolOrdinal, round, position]) - smaller sorts first. */
  readonly order: readonly number[];
}

function compareOrder(a: readonly number[], b: readonly number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

export function resolveMatchNumbers(matches: readonly MatchNumberInput[]): ReadonlyMap<string, number> {
  const result = new Map<string, number>();
  const used = new Set<number>();
  for (const m of matches) {
    if (m.displayNo !== null) {
      result.set(m.id, m.displayNo);
      used.add(m.displayNo);
    }
  }
  const unnumbered = matches
    .filter((m) => m.displayNo === null)
    .sort((a, b) => compareOrder(a.order, b.order));
  let next = 1;
  for (const m of unnumbered) {
    while (used.has(next)) next += 1;
    result.set(m.id, next);
    used.add(next);
    next += 1;
  }
  return result;
}

export interface RevisionNumberingPool {
  readonly id: string;
  readonly categoryId: string;
  readonly ordinal: number;
  readonly memberCount: number;
}

export interface RevisionNumberingMatch {
  readonly id: string;
  readonly poolId: string;
  readonly round: number;
  readonly position: number;
  readonly status: string;
  readonly displayNo: number | null;
}

export interface RevisionNumbering {
  /** Printed number of every match, including the bye of a pool with 2 or more participants. */
  readonly byMatchId: ReadonlyMap<string, number>;
  /** Printed number of every pool whose only participant plays nobody (no real match at all). */
  readonly byPoolId: ReadonlyMap<string, number>;
}

/**
 * The ONE place a revision's printed numbers are decided, shared by the web session view, the
 * category detail view and every export, so a number can never disagree between screen and paper.
 *
 * Always resolved over the WHOLE revision (every category, in `categoryOrder`), never over a filtered
 * subset such as one arena/day: a number must not change just because a page shows fewer categories.
 *
 * - A match the team pinned a number on keeps it (see resolveMatchNumbers).
 * - A bye (WALKOVER) inside a bracket of 2 or more participants is a participant with no opponent
 *   and gets a number too, after the real matches of the same round (the order it is drawn in).
 * - A pool whose single participant has nobody to play (no bracket, or only walkover matches) still
 *   gets exactly one number of its own, in reading order, like the committee's own SPS sheet.
 */
export function resolveRevisionNumbers(
  categoryOrder: readonly string[],
  pools: readonly RevisionNumberingPool[],
  matches: readonly RevisionNumberingMatch[],
): RevisionNumbering {
  const categoryIndex = new Map(categoryOrder.map((id, i) => [id, i]));
  const poolById = new Map(pools.map((p) => [p.id, p]));
  const soloPools = new Set(pools.filter((p) => p.memberCount === 1).map((p) => p.id));
  const realMatchPools = new Set(matches.filter((m) => m.status !== 'WALKOVER').map((m) => m.poolId));
  const inputs: MatchNumberInput[] = [];
  for (const m of matches) {
    // A single participant's own walkover is that pool's solo number, not a second one.
    if (soloPools.has(m.poolId) && m.status === 'WALKOVER' && !realMatchPools.has(m.poolId)) continue;
    const pool = poolById.get(m.poolId);
    inputs.push({
      id: m.id,
      displayNo: m.displayNo,
      order: [
        pool ? (categoryIndex.get(pool.categoryId) ?? 0) : 0,
        pool?.ordinal ?? 0,
        m.round,
        m.status === 'WALKOVER' ? 1 : 0,
        m.position,
      ],
    });
  }
  const soloPrefix = 'solo:';
  for (const p of pools) {
    if (p.memberCount === 1 && !realMatchPools.has(p.id)) {
      inputs.push({
        id: soloPrefix + p.id,
        displayNo: null,
        order: [categoryIndex.get(p.categoryId) ?? 0, p.ordinal, 0, 0, 0],
      });
    }
  }
  const resolved = resolveMatchNumbers(inputs);
  const byMatchId = new Map<string, number>();
  const byPoolId = new Map<string, number>();
  for (const [id, n] of resolved) {
    if (id.startsWith(soloPrefix)) byPoolId.set(id.slice(soloPrefix.length), n);
    else byMatchId.set(id, n);
  }
  return { byMatchId, byPoolId };
}
