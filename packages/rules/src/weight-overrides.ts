import type { RuleSet } from './schema.js';

/**
 * Committee edits to the weight-class tables. A table is identified by `STREAM|DIVISION|GENDER`
 * (for example `SEMI_PRESTASI|JUNIOR|FEMALE`) and replaced by a plain list of "Under N kg" limits in
 * kilograms; the "Over <last>" class is always added after the highest limit, so the table has no
 * gaps by construction.
 */
export type WeightClassOverrides = Readonly<Record<string, readonly number[]>>;

export const weightTableKey = (t: { stream: string; ageDivisionCode: string; gender: string }): string =>
  `${t.stream}|${t.ageDivisionCode}|${t.gender}`;

/** Under limits (kg) of a table: its `-N` classes in order. */
export function underLimitsKg(classes: readonly { readonly code: string }[]): number[] {
  return classes.filter((c) => c.code.startsWith('-')).map((c) => Number(c.code.slice(1)));
}

/** Returns the problems of one list of Under limits (empty when it is valid). */
export function validateUnderLimits(limits: readonly number[]): string[] {
  const problems: string[] = [];
  if (limits.length === 0) problems.push('minimal satu batas berat');
  for (const n of limits) {
    if (!Number.isInteger(n) || n < 1 || n > 300) problems.push(`"${n}" bukan berat (kg) yang valid`);
  }
  for (let i = 1; i < limits.length; i += 1) {
    if ((limits[i] as number) <= (limits[i - 1] as number))
      problems.push(`${limits[i]} harus lebih besar dari ${limits[i - 1]} (urut naik, tanpa duplikat)`);
  }
  return problems;
}

/** Parses "18, 20 22; 24" (also with "Under"/"Over"/"kg" words) into numbers; "Over N" is implied. */
export function parseUnderLimitsText(text: string): number[] {
  const withoutOver = text.replace(/over\s*[+-]?\s*\d+(?:[.,]\d+)?/gi, ' ');
  const nums = withoutOver.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return nums.map((n) => Number(n.replace(',', '.')));
}

/** Throws a readable error when the overrides are malformed or name a table that does not exist. */
export function parseWeightClassOverrides(input: unknown, ruleSet: RuleSet): WeightClassOverrides {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new Error('overrides harus berupa objek');
  const known = new Set(ruleSet.weightClassTables.map(weightTableKey));
  const out: Record<string, number[]> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!known.has(key)) throw new Error(`tabel kelas berat "${key}" tidak dikenal`);
    if (!Array.isArray(value) || !value.every((v) => typeof v === 'number'))
      throw new Error(`${key}: daftar berat harus berupa angka`);
    const problems = validateUnderLimits(value);
    if (problems.length > 0) throw new Error(`${key}: ${problems.join('; ')}`);
    out[key] = value;
  }
  return out;
}

/** A new rule set whose named tables are rebuilt from the given Under limits. Pure. */
export function applyWeightClassOverrides(ruleSet: RuleSet, overrides: WeightClassOverrides): RuleSet {
  const keys = Object.keys(overrides);
  if (keys.length === 0) return ruleSet;
  return {
    ...ruleSet,
    weightClassTables: ruleSet.weightClassTables.map((t) => {
      const limits = overrides[weightTableKey(t)];
      if (!limits) return t;
      const classes: { code: string; lowerExclusiveG: number | null; upperInclusiveG: number | null }[] =
        limits.map((kg, i) => ({
          code: `-${kg}`,
          lowerExclusiveG: i === 0 ? null : (limits[i - 1] as number) * 1000,
          upperInclusiveG: kg * 1000,
        }));
      const last = limits[limits.length - 1] as number;
      classes.push({ code: `+${last}`, lowerExclusiveG: last * 1000, upperInclusiveG: null });
      return {
        ...t,
        completeness: 'OFFICIAL' as const,
        classes,
        provenance: {
          source: 'STAKEHOLDER' as const,
          note: 'Diubah panitia lewat Editor Kelas Berat: setiap kelas Under ditambah kelas Over.',
        },
      };
    }),
  };
}
