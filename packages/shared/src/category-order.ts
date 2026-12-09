/**
 * The committee's expected reading (and playing) order for a list of categories: Kyorugi before
 * Poomsae; the age divisions in competition order (Pra Cadet A, B, C, Cadet, Junior, Senior); within
 * each division Putra first, then Putri; within each gender the weight classes ascending, Under before Over at the same
 * boundary (e.g. -29, -33, ..., -78, +78) -- plain `category_key` string sort put "+" before "-"
 * (ASCII), which showed every Over class above every Under class instead. Shared between the web session view (apps/api's
 * RevisionReadController.session) and the PDF/XLSX export pipeline (packages/db's
 * loadExportModel) so a match's auto-assigned print number (see match-numbering.ts) is identical on
 * screen and on paper -- if the two consumers ordered categories differently, the same unedited
 * match would show a different number in each place.
 */

/** `categoryKey` is `TEMPLATE|DIM=VALUE|...` (packages/intake/src/categories.ts) - parsed
 * generically, never assuming a fixed dimension order. */
export function categoryKeyDims(categoryKey: string): ReadonlyMap<string, string> {
  const dims = new Map<string, string>();
  for (const part of categoryKey.split('|').slice(1)) {
    const eq = part.indexOf('=');
    if (eq > 0) dims.set(part.slice(0, eq), part.slice(eq + 1));
  }
  return dims;
}

const GENDER_ORDER: Readonly<Record<string, number>> = { MALE: 0, FEMALE: 1 };

/** Competition order of the age divisions; an unknown division sorts after every known one. */
const AGE_DIVISION_ORDER: Readonly<Record<string, number>> = {
  PRA_CADET_A: 0,
  PRA_CADET_B: 1,
  PRA_CADET_C: 2,
  PRA_CADET: 2,
  CADET: 3,
  JUNIOR: 4,
  SENIOR: 5,
};

const DISCIPLINE_ORDER: Readonly<Record<string, number>> = { KYORUGI: 0, POOMSAE: 1 };

function weightSortKey(dims: ReadonlyMap<string, string>): number {
  const w = dims.get('WEIGHT_CLASS');
  const m = w ? /^([-+])(\d+)$/.exec(w) : null;
  if (!m) return Number.POSITIVE_INFINITY;
  return m[1] === '-' ? Number(m[2]) : Number(m[2]) + 0.5;
}

const rank = (table: Readonly<Record<string, number>>, value: string | undefined): number =>
  value !== undefined && value in table ? (table[value] as number) : Number.MAX_SAFE_INTEGER;

export function compareCategoriesByWeightClass(
  a: { readonly categoryKey: string; readonly gender: string },
  b: { readonly categoryKey: string; readonly gender: string },
): number {
  const da = categoryKeyDims(a.categoryKey);
  const db = categoryKeyDims(b.categoryKey);
  const disciplineDiff =
    rank(DISCIPLINE_ORDER, da.get('DISCIPLINE')) - rank(DISCIPLINE_ORDER, db.get('DISCIPLINE'));
  if (disciplineDiff !== 0) return disciplineDiff;
  const divisionDiff =
    rank(AGE_DIVISION_ORDER, da.get('AGE_DIVISION')) - rank(AGE_DIVISION_ORDER, db.get('AGE_DIVISION'));
  if (divisionDiff !== 0) return divisionDiff;
  const genderDiff = rank(GENDER_ORDER, a.gender) - rank(GENDER_ORDER, b.gender);
  if (genderDiff !== 0) return genderDiff;
  if (a.gender !== b.gender) return a.gender < b.gender ? -1 : 1;
  const wa = weightSortKey(da);
  const wb = weightSortKey(db);
  if (wa !== wb) return wa < wb ? -1 : 1;
  return a.categoryKey < b.categoryKey ? -1 : a.categoryKey > b.categoryKey ? 1 : 0;
}
