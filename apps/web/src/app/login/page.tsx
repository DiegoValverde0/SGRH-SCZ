'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ZONAS_SANTA_CRUZ } from '@sgrh/domain';
import { PawPrint, ShieldCheck, UserPlus, LogIn } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';
import { FeedbackBanner } from '@/components/UiPrimitives';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@sgrh-scz.org' },
  { label: 'Coordinador', email: 'coordinador@sgrh-scz.org' },
  { label: 'Veterinario', email: 'veterinario@sgrh-scz.org' },
  { label: 'Evaluador', email: 'evaluador@sgrh-scz.org' },
  { label: 'Voluntario', email: 'voluntario@sgrh-scz.org' },
  { label: 'Postulante', email: 'postulante@sgrh-scz.org' },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<readonly string[] | undefined>();
  const [success, setSuccess] = useState<string | null>(null);

  // Login
  const [email, setEmail] = useState('coordinador@sgrh-scz.org');
  const [password, setPassword] = useState('');

  // Registro público (PostulanteAdoptante)
  const [regNombre, setRegNombre] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCi, setRegCi] = useState('');
  const [regNacimiento, setRegNacimiento] = useState('1996-05-14');
  const [regOcupacion, setRegOcupacion] = useState('');
  const [regDireccion, setRegDireccion] = useState('');
  const [regZona, setRegZona] = useState<string>(ZONAS_SANTA_CRUZ[7]);
  const [regTelefono, setRegTelefono] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDetails(undefined);
    setSubmitting(true);
    try {
      const logged = await login(email, password);
      const nav = roleNavigationContext.forRole(logged.rol);
      router.replace(nav.defaultRoute);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setDetails(err.details);
      } else {
        setError('Error inesperado al iniciar sesión.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setDetails(undefined);
    setSubmitting(true);
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          nombre_completo: regNombre,
          email: regEmail,
          password: regPassword,
          ci_documento: regCi,
          fecha_nacimiento: regNacimiento,
          ocupacion: regOcupacion,
          direccion_domicilio: regDireccion,
          zona_ciudad: regZona,
          telefono_contacto: regTelefono || undefined,
        },
      });
      setSuccess(
        'Cuenta creada como Postulante Adoptante. Ahora puedes iniciar sesión.',
      );
      setEmail(regEmail);
      setTab('login');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setDetails(err.details);
      } else {
        setError('No se pudo completar el registro.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2 bg-[#F8FAFC]">
      {/* Panel institucional */}
      <div className="hidden lg:flex flex-col justify-between bg-[#0F172A] p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0D9488]">
            <PawPrint className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">SGRH-SCZ</p>
            <p className="text-xs text-slate-400">Santa Cruz de la Sierra · Bolivia</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Gestión integral de rescates, hogares temporales y adopciones responsables.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Candados clínicos inviolables, control concurrente de cupos, motor de compatibilidad Strategy y verificación pública mediante código QR sin exponer datos sensibles.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-xl font-bold text-[#2DD4BF]">10</p>
              <p className="text-xs text-slate-400">Familias Strategy activas</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-xl font-bold text-[#2DD4BF]">25</p>
              <p className="text-xs text-slate-400">Tablas 3FN en PostgreSQL 15</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-[#2DD4BF]" />
          <span>Autenticación JWT HS256 · RBAC fail-closed · Trazabilidad append-only</span>
        </div>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white">
              <PawPrint className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">SGRH-SCZ</p>
              <p className="text-xs text-slate-500">Refugios y Adopciones</p>
            </div>
          </div>

          <div className="card-surface p-6 sm:p-7 space-y-5">
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Quiero adoptar
              </button>
            </div>

            {error && (
              <FeedbackBanner
                kind="error"
                title={error}
                details={details}
                onClose={() => setError(null)}
              />
            )}
            {success && (
              <FeedbackBanner
                kind="success"
                title={success}
                onClose={() => setSuccess(null)}
              />
            )}

            {tab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Correo electrónico
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Contraseña
                  </label>
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña"
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#0D9488] py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Ingresando...' : 'Entrar al sistema'}
                </button>

                <div className="pt-3 border-t border-[#E2E8F0]">
                  <p className="text-[11px] font-medium text-slate-500 mb-2">
                    Cuentas de prueba sembradas (seleccionar correo):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => setEmail(acc.email)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          email === acc.email
                            ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                            : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Contraseña local: <code>SEED_DEFAULT_PASSWORD</code> en{' '}
                    <code className="whitespace-nowrap">.env</code>.
                  </p>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div>
                  <label
                    htmlFor="reg-nombre"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nombre completo
                  </label>
                  <input
                    id="reg-nombre"
                    name="nombre_completo"
                    type="text"
                    autoComplete="name"
                    required
                    value={regNombre}
                    onChange={(e) => setRegNombre(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Correo
                    </label>
                    <input
                      id="reg-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Contraseña (mín. 8)
                    </label>
                    <input
                      id="reg-password"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-ci"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Cédula (CI)
                    </label>
                    <input
                      id="reg-ci"
                      name="ci_documento"
                      type="text"
                      autoComplete="off"
                      required
                      value={regCi}
                      onChange={(e) => setRegCi(e.target.value)}
                      placeholder="1234567-SC"
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-nacimiento"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Fecha nac. (≥ 21 años)
                    </label>
                    <input
                      id="reg-nacimiento"
                      name="fecha_nacimiento"
                      type="date"
                      autoComplete="bday"
                      required
                      value={regNacimiento}
                      onChange={(e) => setRegNacimiento(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-ocupacion"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Ocupación
                    </label>
                    <input
                      id="reg-ocupacion"
                      name="ocupacion"
                      type="text"
                      autoComplete="organization-title"
                      required
                      value={regOcupacion}
                      onChange={(e) => setRegOcupacion(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-zona"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Zona
                    </label>
                    <select
                      id="reg-zona"
                      name="zona_ciudad"
                      autoComplete="off"
                      value={regZona}
                      onChange={(e) => setRegZona(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pl-3 pr-8 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    >
                      {ZONAS_SANTA_CRUZ.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="reg-direccion"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Dirección
                  </label>
                  <input
                    id="reg-direccion"
                    name="direccion_domicilio"
                    type="text"
                    autoComplete="street-address"
                    required
                    value={regDireccion}
                    onChange={(e) => setRegDireccion(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-telefono"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Teléfono (opcional)
                  </label>
                  <input
                    id="reg-telefono"
                    name="telefono_contacto"
                    type="tel"
                    autoComplete="tel"
                    value={regTelefono}
                    onChange={(e) => setRegTelefono(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#0D9488] py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Registrando...' : 'Crear cuenta de Postulante'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
