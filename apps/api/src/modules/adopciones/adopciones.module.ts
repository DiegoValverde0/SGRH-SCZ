import { Module } from '@nestjs/common';
import { AdopcionesController } from './adopciones.controller';
import { AdopcionesService } from './adopciones.service';

@Module({
  controllers: [AdopcionesController],
  providers: [AdopcionesService],
  exports: [AdopcionesService],
})
export class AdopcionesModule {}
