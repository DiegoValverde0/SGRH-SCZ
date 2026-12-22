import { Module } from '@nestjs/common';
import { AnimalesController, RescatesController } from './rescates.controller';
import { RescatesService } from './rescates.service';

@Module({
  controllers: [RescatesController, AnimalesController],
  providers: [RescatesService],
  exports: [RescatesService],
})
export class RescatesModule {}
