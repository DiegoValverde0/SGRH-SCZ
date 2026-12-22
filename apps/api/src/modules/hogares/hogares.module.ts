import { Module } from '@nestjs/common';
import {
  AsignacionesHogarController,
  HogaresController,
  RelevosController,
} from './hogares.controller';
import { HogaresService } from './hogares.service';

@Module({
  controllers: [
    HogaresController,
    AsignacionesHogarController,
    RelevosController,
  ],
  providers: [HogaresService],
  exports: [HogaresService],
})
export class HogaresModule {}
