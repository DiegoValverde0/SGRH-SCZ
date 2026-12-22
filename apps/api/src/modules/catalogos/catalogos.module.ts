import { Module } from '@nestjs/common';
import {
  ProtocolosSanitariosController,
  VeterinariasController,
} from './catalogos.controller';
import { CatalogosService } from './catalogos.service';

@Module({
  controllers: [VeterinariasController, ProtocolosSanitariosController],
  providers: [CatalogosService],
  exports: [CatalogosService],
})
export class CatalogosModule {}
