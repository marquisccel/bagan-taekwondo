import {
  compareCategoriesByWeightClass,
  resolveRevisionNumbers,
  type RevisionNumbering,
} from '@bagantkd/shared';

import type { Db } from './db.js';

/**
 * The printed numbers of a whole revision, read from the database in ONE place. The web session view
 * and every export (PDF/XLSX) call this same function, so a number the team typed (or that was
 * assigned automatically) is identical on screen and on paper by construction.
 */
export async function loadRevisionNumbering(
  db: Db,
  revisionId: string,
  drawRunId: string,
): Promise<RevisionNumbering> {
  const categories = await db.query<{ category_id: string; category_key: string; gender: string }>(
    `select rc.category_id, c.category_key, c.gender
     from draw_run_category rc join category c on c.id = rc.category_id
     where rc.draw_run_id = $1`,
    [drawRunId],
  );
  categories.sort((a, b) =>
    compareCategoriesByWeightClass(
      { categoryKey: a.category_key, gender: a.gender },
      { categoryKey: b.category_key, gender: b.gender },
    ),
  );
  const pools = await db.query<{
    id: string;
    category_id: string;
    ordinal: number;
    display_no: number | null;
    n: string;
  }>(
    `select p.id, p.category_id, p.ordinal, p.display_no,
            (select count(*) from pool_member pm where pm.pool_id = p.id)::text as n
     from pool p where p.revision_id = $1`,
    [revisionId],
  );
  const matches = await db.query<{
    id: string;
    pool_id: string;
    round: number;
    position: number;
    status: string;
    display_no: number | null;
  }>(
    `select m.id, b.pool_id, m.round, m.position, m.status, m.display_no
     from match m join bracket b on b.id = m.bracket_id join pool p on p.id = b.pool_id
     where p.revision_id = $1`,
    [revisionId],
  );
  return resolveRevisionNumbers(
    categories.map((c) => c.category_id),
    pools.map((p) => ({
      id: p.id,
      categoryId: p.category_id,
      ordinal: p.ordinal,
      memberCount: Number(p.n),
      displayNo: p.display_no,
    })),
    matches.map((m) => ({
      id: m.id,
      poolId: m.pool_id,
      round: m.round,
      position: m.position,
      status: m.status,
      displayNo: m.display_no,
    })),
  );
}
