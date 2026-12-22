import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AccionSistema } from '@sgrh/domain';
import { RequireAction } from '../../common/decorators/auth.decorators';
import { CatalogosService } from './catalogos.service';

@Controller('veterinarias')
export class VeterinariasController {
  constructor(
    @Inject(CatalogosService)
    private readonly catalogosService: CatalogosService,
  ) {}

  @Get()
  @RequireAction(AccionSistema.VER_CATALOGO_ANIMALES)
  listarVeterinarias(@Query('convenio_activo') convenio_activo?: string) {
    return this.catalogosService.listarVeterinarias({ convenio_activo });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.GESTIONAR_CATALOGOS)
  crearVeterinaria(@Body() body: unknown) {
    return this.catalogosService.crearVeterinaria(body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.GESTIONAR_CATALOGOS)
  actualizarVeterinaria(@Param('id') id: string, @Body() body: unknown) {
    return this.catalogosService.actualizarVeterinaria(id, body);
  }
}

@Controller('protocolos-sanitarios')
export class ProtocolosSanitariosController {
  constructor(
    @Inject(CatalogosService)
    private readonly catalogosService: CatalogosService,
  ) {}

  @Get()
  @RequireAction(AccionSistema.VER_CATALOGO_ANIMALES)
  listarProtocolos(@Query('especie') especie?: string) {
    return this.catalogosService.listarProtocolos({ especie });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.GESTIONAR_CATALOGOS)
  crearProtocolo(@Body() body: unknown) {
    return this.catalogosService.crearProtocolo(body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.GESTIONAR_CATALOGOS)
  actualizarProtocolo(@Param('id') id: string, @Body() body: unknown) {
    return this.catalogosService.actualizarProtocolo(id, body);
  }
}
