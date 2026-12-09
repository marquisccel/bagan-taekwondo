import { underLimitsKg, weightTableKey, applyWeightClassOverrides } from '@bagantkd/rules';
import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';

import { ActorGuard } from '../auth/actor.guard';
import { ActorScope } from '../auth/tournament-scope.decorator';
import { ApiError } from '../errors/api-error';
import { loadBaseRuleSet, readOverrides, saveOverrides } from './rule-set-source';

export interface WeightClassTableView {
  readonly key: string;
  readonly stream: string;
  readonly ageDivisionCode: string;
  readonly gender: string;
  /** Current Under limits (kg), as the next upload will use them. */
  readonly limits: readonly number[];
  /** Limits shipped with the system. */
  readonly defaultLimits: readonly number[];
  readonly edited: boolean;
}

/**
 * The committee's weight-class tables, editable. Edits are stored in a local file and applied to the
 * rule set of every NEW upload; a tournament that already has its participants loaded keeps the
 * tables it was loaded with until the workbook is uploaded again.
 */
@Controller('weight-classes')
@UseGuards(ActorGuard)
@ActorScope()
export class WeightClassController {
  @Get()
  list(): { readonly tables: readonly WeightClassTableView[] } {
    const base = loadBaseRuleSet();
    const overrides = readOverrides(base);
    const current = applyWeightClassOverrides(base, overrides);
    return {
      tables: base.weightClassTables.map((t, i) => {
        const key = weightTableKey(t);
        return {
          key,
          stream: t.stream,
          ageDivisionCode: t.ageDivisionCode,
          gender: t.gender,
          limits: underLimitsKg(current.weightClassTables[i]?.classes ?? t.classes),
          defaultLimits: underLimitsKg(t.classes),
          edited: overrides[key] !== undefined,
        };
      }),
    };
  }

  /** Replaces all edits: body `{ overrides: { "STREAM|DIVISION|GENDER": [18, 20, ...] } }`. */
  @Put()
  save(@Body() raw: unknown): { readonly ok: true } {
    const overrides = (raw as { overrides?: unknown } | null)?.overrides;
    try {
      saveOverrides(overrides ?? {});
    } catch (e) {
      throw new ApiError('VALIDATION_ERROR', e instanceof Error ? e.message : 'overrides tidak valid');
    }
    return { ok: true };
  }
}
