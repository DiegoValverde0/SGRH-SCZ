export const ZONAS_SANTA_CRUZ = [
  '1er Anillo Centro',
  '2do Anillo Norte',
  '2do Anillo Sur',
  '3er Anillo Interno',
  '3er Anillo Externo',
  '4to Anillo Norte',
  '4to Anillo Sur',
  'Equipetrol',
  'Urbarí',
  'Las Palmas',
  'Sirari',
  'Hamacas',
  'Los Tusequis',
  'Plan 3000',
  'Villa 1ro de Mayo',
  'Pampa de la Isla',
  'Los Lotes',
  'Radial 26',
  'Urubó',
] as const;

export type ZonaSantaCruz = (typeof ZONAS_SANTA_CRUZ)[number];

export function esZonaSantaCruzValida(zona: string): zona is ZonaSantaCruz {
  return (ZONAS_SANTA_CRUZ as readonly string[]).includes(zona);
}
