import { Module } from '@nestjs/common';
import { SanitarioController } from './sanitario.controller';
import { SanitarioService } from './sanitario.service';

@Module({
  controllers: [SanitarioController],
  providers: [SanitarioService],
  exports: [SanitarioService],
})
export class SanitarioModule {}
