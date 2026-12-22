export const RolUsuario = {
  AdministradorRefugio: 'AdministradorRefugio',
  CoordinadorRescatesHogares: 'CoordinadorRescatesHogares',
  MedicoVeterinarioAliado: 'MedicoVeterinarioAliado',
  EvaluadorAdopciones: 'EvaluadorAdopciones',
  VoluntarioHogarTemporal: 'VoluntarioHogarTemporal',
  PostulanteAdoptante: 'PostulanteAdoptante',
} as const;
export type RolUsuario = (typeof RolUsuario)[keyof typeof RolUsuario];

export const UrgenciaRescate = {
  Baja: 'Baja',
  Media: 'Media',
  Alta: 'Alta',
  Critica: 'Critica',
} as const;
export type UrgenciaRescate = (typeof UrgenciaRescate)[keyof typeof UrgenciaRescate];

export const EstadoReporteRescate = {
  Pendiente: 'Pendiente',
  EnAtencion: 'EnAtencion',
  Rescatado: 'Rescatado',
  CerradoSinHallazgo: 'CerradoSinHallazgo',
  Cancelado: 'Cancelado',
} as const;
export type EstadoReporteRescate =
  (typeof EstadoReporteRescate)[keyof typeof EstadoReporteRescate];

export const EspecieAnimal = {
  Perro: 'Perro',
  Gato: 'Gato',
} as const;
export type EspecieAnimal = (typeof EspecieAnimal)[keyof typeof EspecieAnimal];

export const SexoAnimal = {
  Macho: 'Macho',
  Hembra: 'Hembra',
  Desconocido: 'Desconocido',
} as const;
export type SexoAnimal = (typeof SexoAnimal)[keyof typeof SexoAnimal];

export const TamanoAnimal = {
  Pequeno: 'Pequeno',
  Mediano: 'Mediano',
  Grande: 'Grande',
} as const;
export type TamanoAnimal = (typeof TamanoAnimal)[keyof typeof TamanoAnimal];

export const EstadoAnimal = {
  Reportado: 'Reportado',
  EnCuarentena: 'EnCuarentena',
  EnTratamiento: 'EnTratamiento',
  ListoParaAdopcion: 'ListoParaAdopcion',
  EnProcesoAdopcion: 'EnProcesoAdopcion',
  Adoptado: 'Adoptado',
  CerradoExitoso: 'CerradoExitoso',
} as const;
export type EstadoAnimal = (typeof EstadoAnimal)[keyof typeof EstadoAnimal];

export const TipoVivienda = {
  Casa: 'Casa',
  Departamento: 'Departamento',
  Quinta: 'Quinta',
  Otro: 'Otro',
} as const;
export type TipoVivienda = (typeof TipoVivienda)[keyof typeof TipoVivienda];

export const EstadoHabilitacionHogar = {
  Activo: 'Activo',
  Pausado: 'Pausado',
  Suspendido: 'Suspendido',
} as const;
export type EstadoHabilitacionHogar =
  (typeof EstadoHabilitacionHogar)[keyof typeof EstadoHabilitacionHogar];

export const EstadoAsignacionHogar = {
  Activa: 'Activa',
  Finalizada: 'Finalizada',
  Relevada: 'Relevada',
  Cancelada: 'Cancelada',
} as const;
export type EstadoAsignacionHogar =
  (typeof EstadoAsignacionHogar)[keyof typeof EstadoAsignacionHogar];

export const EstadoAnimoAnimal = {
  Optimo: 'Optimo',
  Tranquilo: 'Tranquilo',
  Ansioso: 'Ansioso',
  Decaido: 'Decaido',
  Agresivo: 'Agresivo',
} as const;
export type EstadoAnimoAnimal =
  (typeof EstadoAnimoAnimal)[keyof typeof EstadoAnimoAnimal];

export const NivelApetito = {
  Normal: 'Normal',
  Aumentado: 'Aumentado',
  Disminuido: 'Disminuido',
  Nulo: 'Nulo',
} as const;
export type NivelApetito = (typeof NivelApetito)[keyof typeof NivelApetito];

export const MotivoRelevoHogar = {
  Viaje: 'Viaje',
  EmergenciaPersonal: 'EmergenciaPersonal',
  IncompatibilidadConductual: 'IncompatibilidadConductual',
  FinPlazoAcordado: 'FinPlazoAcordado',
  CambioSaludAnimal: 'CambioSaludAnimal',
  Otro: 'Otro',
} as const;
export type MotivoRelevoHogar =
  (typeof MotivoRelevoHogar)[keyof typeof MotivoRelevoHogar];

export const EstadoSolicitudRelevo = {
  Pendiente: 'Pendiente',
  EnBusqueda: 'EnBusqueda',
  Reasignado: 'Reasignado',
  Cancelado: 'Cancelado',
} as const;
export type EstadoSolicitudRelevo =
  (typeof EstadoSolicitudRelevo)[keyof typeof EstadoSolicitudRelevo];

export const TipoRequisitoSanitario = {
  Vacuna: 'Vacuna',
  Desparasitacion: 'Desparasitacion',
  ExamenClinico: 'ExamenClinico',
  Esterilizacion: 'Esterilizacion',
} as const;
export type TipoRequisitoSanitario =
  (typeof TipoRequisitoSanitario)[keyof typeof TipoRequisitoSanitario];

export const EstadoProcedimientoEsterilizacion = {
  Realizada: 'Realizada',
  ExentoPorEdad: 'ExentoPorEdad',
  ExentoPorSalud: 'ExentoPorSalud',
} as const;
export type EstadoProcedimientoEsterilizacion =
  (typeof EstadoProcedimientoEsterilizacion)[keyof typeof EstadoProcedimientoEsterilizacion];

export const EstadoPostulante = {
  Activo: 'Activo',
  Observado: 'Observado',
  Suspendido: 'Suspendido',
} as const;
export type EstadoPostulante =
  (typeof EstadoPostulante)[keyof typeof EstadoPostulante];

export const EstadoSolicitudAdopcion = {
  Recibida: 'Recibida',
  EnEvaluacionCuestionario: 'EnEvaluacionCuestionario',
  VisitaProgramada: 'VisitaProgramada',
  Aprobada: 'Aprobada',
  ContratoFirmado: 'ContratoFirmado',
  Rechazada: 'Rechazada',
  CanceladaPorAdopcion: 'CanceladaPorAdopcion',
  Retirada: 'Retirada',
} as const;
export type EstadoSolicitudAdopcion =
  (typeof EstadoSolicitudAdopcion)[keyof typeof EstadoSolicitudAdopcion];

export const ResultadoVisitaDomiciliaria = {
  Aprobada: 'Aprobada',
  Condicionada: 'Condicionada',
  Rechazada: 'Rechazada',
} as const;
export type ResultadoVisitaDomiciliaria =
  (typeof ResultadoVisitaDomiciliaria)[keyof typeof ResultadoVisitaDomiciliaria];

export const EstadoContratoAdopcion = {
  Vigente: 'Vigente',
  FinalizadoExitoso: 'FinalizadoExitoso',
  Revocado: 'Revocado',
} as const;
export type EstadoContratoAdopcion =
  (typeof EstadoContratoAdopcion)[keyof typeof EstadoContratoAdopcion];

export const TipoVerificacionSeguimiento = {
  VisitaPresencial: 'VisitaPresencial',
  Videollamada: 'Videollamada',
  ReporteFotografico: 'ReporteFotografico',
} as const;
export type TipoVerificacionSeguimiento =
  (typeof TipoVerificacionSeguimiento)[keyof typeof TipoVerificacionSeguimiento];

export const EstadoHitoSeguimiento = {
  Pendiente: 'Pendiente',
  Cumplido: 'Cumplido',
  Atrasado: 'Atrasado',
  Incumplido: 'Incumplido',
  Cancelado: 'Cancelado',
} as const;
export type EstadoHitoSeguimiento =
  (typeof EstadoHitoSeguimiento)[keyof typeof EstadoHitoSeguimiento];

export const CondicionFisicaPostAdopcion = {
  Optima: 'Optima',
  Buena: 'Buena',
  Regular: 'Regular',
  Deficiente: 'Deficiente',
  Critica: 'Critica',
} as const;
export type CondicionFisicaPostAdopcion =
  (typeof CondicionFisicaPostAdopcion)[keyof typeof CondicionFisicaPostAdopcion];

export const EstadoEntornoPostAdopcion = {
  Adecuado: 'Adecuado',
  ConObservaciones: 'ConObservaciones',
  Inadecuado: 'Inadecuado',
  Riesgoso: 'Riesgoso',
} as const;
export type EstadoEntornoPostAdopcion =
  (typeof EstadoEntornoPostAdopcion)[keyof typeof EstadoEntornoPostAdopcion];

export const CalificacionGeneralVisita = {
  Optimo: 'Optimo',
  Aceptable: 'Aceptable',
  Deficiente: 'Deficiente',
  Critico: 'Critico',
} as const;
export type CalificacionGeneralVisita =
  (typeof CalificacionGeneralVisita)[keyof typeof CalificacionGeneralVisita];

export const OrigenAlertaBienestar = {
  AtrasoHito: 'AtrasoHito',
  CalificacionDeficiente: 'CalificacionDeficiente',
  DenunciaExterna: 'DenunciaExterna',
  IncumplimientoEsterilizacion: 'IncumplimientoEsterilizacion',
} as const;
export type OrigenAlertaBienestar =
  (typeof OrigenAlertaBienestar)[keyof typeof OrigenAlertaBienestar];

export const SeveridadAlerta = {
  Baja: 'Baja',
  Media: 'Media',
  Alta: 'Alta',
  Critica: 'Critica',
} as const;
export type SeveridadAlerta =
  (typeof SeveridadAlerta)[keyof typeof SeveridadAlerta];

export const EstadoAlertaBienestar = {
  Abierta: 'Abierta',
  EnInvestigacion: 'EnInvestigacion',
  Resuelta: 'Resuelta',
  EscaladaRevocatoria: 'EscaladaRevocatoria',
} as const;
export type EstadoAlertaBienestar =
  (typeof EstadoAlertaBienestar)[keyof typeof EstadoAlertaBienestar];

export const CausalRevocatoria = {
  Maltrato: 'Maltrato',
  Abandono: 'Abandono',
  IncumplimientoSeguimiento: 'IncumplimientoSeguimiento',
  IncumplimientoEsterilizacion: 'IncumplimientoEsterilizacion',
  EntregaATerceros: 'EntregaATerceros',
  CondicionesInadecuadas: 'CondicionesInadecuadas',
} as const;
export type CausalRevocatoria =
  (typeof CausalRevocatoria)[keyof typeof CausalRevocatoria];

export const EstadoExpedienteRevocatoria = {
  Abierto: 'Abierto',
  EnEjecucion: 'EnEjecucion',
  Ejecutada: 'Ejecutada',
  CerradoSinEfecto: 'CerradoSinEfecto',
} as const;
export type EstadoExpedienteRevocatoria =
  (typeof EstadoExpedienteRevocatoria)[keyof typeof EstadoExpedienteRevocatoria];
