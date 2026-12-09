import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { runIntake } from './pipeline.js';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const ruleSet: unknown = JSON.parse(
  readFileSync(root('fixtures/rulesets/piala-gubernur-2026.provisional.json'), 'utf-8'),
);

const HEADER =
  'id_athlete,nama_tim,nik,namalengkap,jeniskelamin,tanggallahir,tinggibadan,beratbadan,sabuk,klasifikasi,divisi,class,tim_kontingen';
const row = (id: string, name: string, weightKg: string, cls: string): string =>
  `${id},Tim A,,${name},Perempuan,2010-03-02,155.00,${weightKg},GEUP 9 - KUNING,KYORUGI SEMI PRESTASI,JUNIOR,${cls},Tim A`;

const run = (rows: string[]) =>
  runIntake({
    sourceName: 'weight-mismatch.csv',
    bytes: new TextEncoder().encode([HEADER, ...rows].join('\n') + '\n'),
    ruleSet,
  });

/** QA audit 2026-12: a participant whose registered weight does not fit the class they signed up
 * for must still be placed in that class's bracket, flagged for review -- never withheld. */
describe('a registered weight that does not fit the declared class', () => {
  const result = run([
    row('M1', 'PESERTA SESUAI', '40.00', '-42'),
    row('M2', 'PESERTA TERLALU BERAT', '49.50', '-42'),
    row('M3', 'PESERTA TERLALU RINGAN', '30.00', '-44'),
  ]);

  it('flags the mismatch as a warning, not an error', () => {
    const mismatches = result.issues.filter((i) => i.code === 'WEIGHT_CLASS_MISMATCH');
    expect(mismatches.length).toBeGreaterThanOrEqual(1);
    expect(mismatches.every((i) => i.severity === 'WARNING')).toBe(true);
  });

  it('keeps every such participant READY, in their declared category, with no blocking reason', () => {
    const byName = (name: string) => {
      const personRows = result.rows.filter((r) => r.fields.name.value === name);
      return result.entries.find((e) => personRows.some((r) => e.memberRows.includes(r.ref)));
    };
    for (const name of ['PESERTA TERLALU BERAT', 'PESERTA TERLALU RINGAN']) {
      const entry = byName(name);
      expect(entry, name).toBeDefined();
      expect(entry?.eligibility).toBe('READY');
      expect(entry?.blockingReasons).toEqual([]);
      expect(entry?.categoryKey).toContain('WEIGHT_CLASS=');
    }
  });
});
