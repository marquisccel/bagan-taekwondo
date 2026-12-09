import { Module } from '@nestjs/common';

import { WeightClassController } from '../rule-set/weight-class.controller';
import { DrawPreflightController } from './draw-preflight.controller';
import { EntryInspectionController } from './entry-inspection.controller';
import { ScheduleController } from './schedule.controller';
import { TournamentController } from './tournament.controller';
import { TournamentListController } from './tournament-list.controller';

@Module({
  controllers: [
    TournamentListController,
    TournamentController,
    EntryInspectionController,
    DrawPreflightController,
    ScheduleController,
    WeightClassController,
  ],
})
export class TournamentModule {}
