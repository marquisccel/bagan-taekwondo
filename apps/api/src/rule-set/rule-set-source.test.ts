import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadRuleSet, overridesFile, saveOverrides } from './rule-set-source';

const KEY = 'SEMI_PRESTASI|JUNIOR|FEMALE';
const juniorFemale = (rs: ReturnType<typeof loadRuleSet>) =>
  rs.weightClassTables.find(
    (t) => t.stream === 'SEMI_PRESTASI' && t.ageDivisionCode === 'JUNIOR' && t.gender === 'FEMALE',
  )!;

describe('rule set with committee weight-class edits', () => {
  const previous = process.env['WEIGHT_CLASS_OVERRIDES_FILE'];
  beforeEach(() => {
    process.env['WEIGHT_CLASS_OVERRIDES_FILE'] = join(mkdtempSync(join(tmpdir(), 'wc-')), 'o.json');
  });
  afterEach(() => {
    if (previous === undefined) delete process.env['WEIGHT_CLASS_OVERRIDES_FILE'];
    else process.env['WEIGHT_CLASS_OVERRIDES_FILE'] = previous;
  });

  it('uses the shipped tables until an edit is saved, then the edited ones, then the shipped ones again', () => {
    const shipped = juniorFemale(loadRuleSet()).classes.map((c) => c.code);
    saveOverrides({ [KEY]: [40, 45] });
    expect(juniorFemale(loadRuleSet()).classes.map((c) => c.code)).toEqual(['-40', '-45', '+45']);
    saveOverrides({});
    expect(existsSync(overridesFile())).toBe(false);
    expect(juniorFemale(loadRuleSet()).classes.map((c) => c.code)).toEqual(shipped);
  });

  it('refuses an invalid edit without touching the saved file', () => {
    saveOverrides({ [KEY]: [40, 45] });
    expect(() => saveOverrides({ [KEY]: [45, 40] })).toThrow();
    expect(juniorFemale(loadRuleSet()).classes.map((c) => c.code)).toEqual(['-40', '-45', '+45']);
  });
});
