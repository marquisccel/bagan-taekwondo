import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { RuleSet } from '@bagantkd/rules';
import { describe, expect, it } from 'vitest';

import { applyEntryCorrection } from './correction.js';
import { runIntake } from './pipeline.js';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const ruleSet = JSON.parse(
  readFileSync(root('fixtures/rulesets/piala-gubernur-2026.provisional.json'), 'utf-8'),
) as RuleSet;

const HEADER =
  'id_athlete,nama_tim,nik,namalengkap,jeniskelamin,tanggallahir,tinggibadan,beratbadan,sabuk,klasifikasi,divisi,class,tim_kontingen';
const line = (id: string, cls: string) =>
  `${id},Tim A,,PESERTA ${id},Perempuan,2010-03-02,155.00,40.00,GEUP 9 - KUNING,KYORUGI SEMI PRESTASI,JUNIOR,${cls},Tim A`;

const intake = runIntake({
  sourceName: 'c.csv',
  bytes: new TextEncoder().encode([HEADER, line('A1', '-42'), line('A2', '-999')].join('\n') + '\n'),
  ruleSet,
});
const snapshot = intake.snapshot!;
const byRef = (ref: string) => snapshot.entries.find((e) => e.externalRef === ref)!;

describe('applyEntryCorrection', () => {
  it('a blocked entry with a bad class becomes READY in the corrected class', () => {
    const bad = byRef('A2');
    expect(bad.eligibility).toBe('BLOCKED');
    const out = applyEntryCorrection(snapshot, ruleSet, bad.entryId, { weightClassCode: '-44' });
    const fixed = out!.snapshot.entries.find((e) => e.entryId === bad.entryId)!;
    expect(fixed.eligibility).toBe('READY');
    expect(fixed.blockingReasons).toEqual([]);
    expect(fixed.categoryKey).toContain('WEIGHT_CLASS=-44');
  });

  it('a class that does not exist stays blocked', () => {
    const ok = byRef('A1');
    const out = applyEntryCorrection(snapshot, ruleSet, ok.entryId, { weightClassCode: '-43' });
    const e = out!.snapshot.entries.find((x) => x.entryId === ok.entryId)!;
    expect(e.eligibility).toBe('BLOCKED');
    expect(e.blockingReasons).toContain('UNKNOWN_CLASS');
  });

  it('a corrected weight is carried to the member and the original snapshot is untouched', () => {
    const ok = byRef('A1');
    const out = applyEntryCorrection(snapshot, ruleSet, ok.entryId, { weightG: 41500 });
    expect(out!.snapshot.entries.find((x) => x.entryId === ok.entryId)!.members[0]!.weightG).toBe(41500);
    expect(byRef('A1').members[0]!.weightG).toBe(40000);
    expect(out!.fingerprint).not.toBe(intake.snapshotFingerprint);
  });

  it('returns null for an entry that is not in the snapshot', () => {
    expect(applyEntryCorrection(snapshot, ruleSet, 'nope', { weightG: 1 })).toBeNull();
  });

  it('keeps a missing-weight block until the weight itself is corrected, then releases it', () => {
    const nl = String.fromCharCode(10);
    const csv = [HEADER, line('A3', '-42').replace(',155.00,40.00,', ',155.00,0.00,')].join(nl) + nl;
    const r = runIntake({ sourceName: 'm.csv', bytes: new TextEncoder().encode(csv), ruleSet });
    const e = r.snapshot!.entries[0]!;
    expect(e.blockingReasons).toContain('WEIGHT_MISSING');
    const stillBlocked = applyEntryCorrection(r.snapshot!, ruleSet, e.entryId, {
      beltCode: e.members[0]!.beltCode,
    })!;
    expect(stillBlocked.snapshot.entries[0]!.eligibility).toBe('BLOCKED');
    const fixed = applyEntryCorrection(r.snapshot!, ruleSet, e.entryId, { weightG: 41000 })!;
    expect(fixed.snapshot.entries[0]!.eligibility).toBe('READY');
  });

  it('rejects an implausible corrected weight', () => {
    const ok = byRef('A1');
    const out = applyEntryCorrection(snapshot, ruleSet, ok.entryId, { weightG: 900000 })!;
    expect(out.snapshot.entries.find((x) => x.entryId === ok.entryId)!.eligibility).toBe('BLOCKED');
  });
});
