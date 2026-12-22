import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { AdopcionesModule } from './modules/adopciones/adopciones.module';
import { AuthGuard } from './modules/auth/auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { RolesGuard } from './modules/auth/roles.guard';
import { CatalogosModule } from './modules/catalogos/catalogos.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HogaresModule } from './modules/hogares/hogares.module';
import { RescatesModule } from './modules/rescates/rescates.module';
import { SanitarioModule } from './modules/sanitario/sanitario.module';
import { SeguimientoModule } from './modules/seguimiento/seguimiento.module';
import { StrategiesModule } from './modules/strategies/strategies.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';

@Module({
  imports: [
    DatabaseModule,
    StrategiesModule,
    AuthModule,
    UsuariosModule,
    CatalogosModule,
    RescatesModule,
    HogaresModule,
    SanitarioModule,
    AdopcionesModule,
    SeguimientoModule,
    DashboardModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: DomainExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
