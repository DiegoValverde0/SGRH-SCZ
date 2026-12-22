export function maskCi(ci: string): string {
  if (ci.length <= 3) {
    return '***';
  }
  return `${'*'.repeat(Math.min(ci.length - 3, 6))}${ci.slice(-3)}`;
}

export function maskPhone(telefono: string | null): string | null {
  if (telefono === null) {
    return null;
  }
  if (telefono.length <= 3) {
    return '***';
  }
  return `${'*'.repeat(Math.min(telefono.length - 3, 5))}${telefono.slice(-3)}`;
}

export function maskAddress(): string {
  return '*** (restringido)';
}
