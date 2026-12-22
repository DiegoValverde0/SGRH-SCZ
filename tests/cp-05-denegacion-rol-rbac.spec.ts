import { describe, expect, it } from '@jest/globals';
import {
  AccionSistema,
  ForbiddenRoleError,
  RolUsuario,
  assertRoleAllowed,
  tienePermiso,
} from '@sgrh/domain';

describe('CP-05 (Seguridad / RNF-01 / RF-09): Denegación de acceso por rol (RBAC)', () => {
  it('lanza ForbiddenRoleError (403) cuando VoluntarioHogarTemporal intenta EMITIR_ALTA_MEDICA', () => {
    let errorCapturado: unknown;
    try {
      assertRoleAllowed(
        RolUsuario.VoluntarioHogarTemporal,
        AccionSistema.EMITIR_ALTA_MEDICA,
      );
    } catch (error) {
      errorCapturado = error;
    }

    expect(errorCapturado).toBeInstanceOf(ForbiddenRoleError);
    expect((errorCapturado as ForbiddenRoleError).statusCode).toBe(403);
    expect((errorCapturado as ForbiddenRoleError).code).toBe('FORBIDDEN_ROLE');
  });

  it('deniega EMITIR_ALTA_MEDICA y REVOCAR_ALTA_MEDICA a todos los roles distintos de MedicoVeterinarioAliado', () => {
    const rolesNoVeterinarios = (Object.values(RolUsuario) as RolUsuario[]).filter(
      (rol) => rol !== RolUsuario.MedicoVeterinarioAliado,
    );

    for (const rol of rolesNoVeterinarios) {
      expect(tienePermiso(rol, AccionSistema.EMITIR_ALTA_MEDICA)).toBe(false);
      expect(tienePermiso(rol, AccionSistema.REVOCAR_ALTA_MEDICA)).toBe(false);
      expect(() =>
        assertRoleAllowed(rol, AccionSistema.EMITIR_ALTA_MEDICA),
      ).toThrow(ForbiddenRoleError);
    }
  });

  it('autoriza a MedicoVeterinarioAliado para EMITIR_ALTA_MEDICA y REVOCAR_ALTA_MEDICA', () => {
    expect(
      tienePermiso(RolUsuario.MedicoVeterinarioAliado, AccionSistema.EMITIR_ALTA_MEDICA),
    ).toBe(true);
    expect(
      tienePermiso(RolUsuario.MedicoVeterinarioAliado, AccionSistema.REVOCAR_ALTA_MEDICA),
    ).toBe(true);
    expect(() =>
      assertRoleAllowed(
        RolUsuario.MedicoVeterinarioAliado,
        AccionSistema.EMITIR_ALTA_MEDICA,
      ),
    ).not.toThrow();
  });

  it('restringe VER_DATOS_PERSONALES (RNF-02) excluyendo a PostulanteAdoptante y VoluntarioHogarTemporal', () => {
    expect(
      tienePermiso(RolUsuario.PostulanteAdoptante, AccionSistema.VER_DATOS_PERSONALES),
    ).toBe(false);
    expect(
      tienePermiso(
        RolUsuario.VoluntarioHogarTemporal,
        AccionSistema.VER_DATOS_PERSONALES,
      ),
    ).toBe(false);
    expect(() =>
      assertRoleAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.VER_DATOS_PERSONALES,
      ),
    ).toThrow(ForbiddenRoleError);

    expect(
      tienePermiso(RolUsuario.AdministradorRefugio, AccionSistema.VER_DATOS_PERSONALES),
    ).toBe(true);
    expect(
      tienePermiso(
        RolUsuario.CoordinadorRescatesHogares,
        AccionSistema.VER_DATOS_PERSONALES,
      ),
    ).toBe(true);
    expect(
      tienePermiso(RolUsuario.EvaluadorAdopciones, AccionSistema.VER_DATOS_PERSONALES),
    ).toBe(true);
  });
});
