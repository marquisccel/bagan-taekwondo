import type { Gender } from '@bagantkd/domain';
import type { RuleSet } from '@bagantkd/rules';
import { fingerprint, type Fingerprint } from '@bagantkd/shared';

import { deriveCategory } from './categories.js';
import { parseWeightClass } from './normalize.js';
import type { IntakeSnapshot, SnapshotEntry, SnapshotMember } from './snapshot.js';

/** What the committee may correct on an individual entry (all optional; absent = unchanged). */
export interface EntryCorrection {
  readonly gender?: Gender | null;
  readonly birthYear?: number | null;
  readonly heightMm?: number | null;
  readonly weightG?: number | null;
  readonly beltCode?: string | null;
  readonly ageDivisionCode?: string | null;
  readonly weightClassCode?: string | null;
}

const has = (c: EntryCorrection, k: keyof EntryCorrection): boolean => c[k] !== undefined && c[k] !== null;

/**
 * Applies a committee correction to ONE individual entry of an intake snapshot and returns a new
 * snapshot (the old one is never touched). Category, eligibility and blocking reasons are
 * re-derived from the rule set, so a corrected entry joins the draw exactly as if the corrected
 * value had been in the uploaded file. Returns null when the entry is not in the snapshot or is not
 * an individual entry. A weight that does not fit the declared class stays a review warning only
 * (it never blocks).
 */
export function applyEntryCorrection(
  snapshot: IntakeSnapshot,
  ruleSet: RuleSet,
  entryId: string,
  correction: EntryCorrection,
): { snapshot: IntakeSnapshot; fingerprint: Fingerprint } | null {
  const old = snapshot.entries.find((e) => e.entryId === entryId);
  if (!old || old.format !== 'INDIVIDUAL' || old.members.length !== 1) return null;
  const m0 = old.members[0] as SnapshotMember;

  const member: SnapshotMember = {
    ...m0,
    gender: has(correction, 'gender') ? (correction.gender ?? null) : m0.gender,
    birthYear: has(correction, 'birthYear') ? (correction.birthYear ?? null) : m0.birthYear,
    heightMm: has(correction, 'heightMm') ? (correction.heightMm ?? null) : m0.heightMm,
    weightG: has(correction, 'weightG') ? (correction.weightG ?? null) : m0.weightG,
    beltCode: has(correction, 'beltCode') ? (correction.beltCode ?? null) : m0.beltCode,
  };

  const divisionCode = has(correction, 'ageDivisionCode')
    ? (correction.ageDivisionCode ?? old.ageDivisionCode)
    : old.ageDivisionCode;
  let weightClass: string | null = old.weightClassCode;
  if (has(correction, 'weightClassCode')) {
    const parsed = parseWeightClass(correction.weightClassCode ?? '');
    weightClass = parsed.kind === 'CANONICAL' ? parsed.code : null;
  }

  // Data-quality reasons the entry already carried stay, unless this correction touched the field the
  // reason is about. Category and class reasons are re-derived below.
  const touchedHeight = has(correction, 'heightMm');
  const touchedWeight = has(correction, 'weightG');
  const touchedAge = has(correction, 'ageDivisionCode') || has(correction, 'birthYear');
  const derivedReasons = new Set([
    'UNKNOWN_CLASS',
    'UNKNOWN_AGE_DIVISION',
    'NO_CATEGORY_TEMPLATE',
    'MOVEMENT_UNRESOLVED',
    'CATEGORY_KEY_INCOMPLETE',
    'AMBIGUOUS_WEIGHT_CLASS',
  ]);
  const reasons: string[] = old.blockingReasons.filter((r) => {
    if (derivedReasons.has(r)) return false;
    if (r === 'HEIGHT_WEIGHT_LIKELY_SWAPPED') return !(touchedHeight && touchedWeight);
    if (r.startsWith('HEIGHT_')) return !touchedHeight;
    if (r.startsWith('WEIGHT_')) return !touchedWeight;
    if (r === 'AGE_DIVISION_CONFLICT') return !touchedAge;
    return true;
  });
  const { heightMm: hRange, weightG: wRange } = ruleSet.plausibility;
  if (
    touchedHeight &&
    member.heightMm !== null &&
    (member.heightMm < hRange.min || member.heightMm > hRange.max)
  )
    reasons.push('HEIGHT_OUT_OF_RANGE');
  if (
    touchedWeight &&
    member.weightG !== null &&
    (member.weightG < wRange.min || member.weightG > wRange.max)
  )
    reasons.push('WEIGHT_OUT_OF_RANGE');
  if (!ruleSet.ageDivisions.some((d) => d.code === divisionCode)) reasons.push('UNKNOWN_AGE_DIVISION');

  const derived = deriveCategory(
    {
      stream: old.stream,
      discipline: old.discipline,
      format: old.format,
      divisionCode,
      weightClass,
      memberGenders: [member.gender],
      memberBelts: [member.beltCode],
    },
    ruleSet,
    false,
  );
  for (const g of derived.gaps) reasons.push(g);

  if (derived.template !== null && derived.key !== null && weightClass !== null) {
    // The class must exist in the rule set's table for this stream, division and gender.
    const table = ruleSet.weightClassTables.find(
      (t) => t.stream === old.stream && t.ageDivisionCode === divisionCode && t.gender === derived.gender,
    );
    if (table && !table.classes.some((c) => c.code === weightClass)) reasons.push('UNKNOWN_CLASS');
  }

  const blocked = reasons.length > 0;
  const entry: SnapshotEntry = {
    ...old,
    ageDivisionCode: divisionCode,
    categoryKey: blocked ? null : derived.key,
    categoryGender: derived.gender,
    weightClassCode: weightClass,
    eligibility: blocked ? 'BLOCKED' : 'READY',
    blockingReasons: blocked ? [...new Set(reasons)] : [],
    members: [member],
  };

  const next: IntakeSnapshot = {
    ...snapshot,
    entries: snapshot.entries.map((e) => (e.entryId === entryId ? entry : e)),
  };
  return { snapshot: next, fingerprint: fingerprint(next) };
}
