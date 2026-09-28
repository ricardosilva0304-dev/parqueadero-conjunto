'use client'

// Login con el mismo lenguaje visual del sidebar: tinta violeta + caléndula.
// El Client Component usa useActionState para mostrar los errores que
// devuelve el server action login() (credenciales incorrectas, rate limit...).

import { useActionState, useState } from 'react'
import { login } from './actions'
import {
  Car, AlertCircle, IdCard, Lock, Eye, EyeOff, LogIn,
  ScanLine, ParkingSquare, BarChart3,
} from 'lucide-react'

type ActionState = { error?: string } | null

// Wrapper del server action compatible con useActionState
async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return login(formData) as Promise<ActionState>
}

const FUNCIONES = [
  { icon: ParkingSquare, titulo: 'Control de parqueadero', texto: 'Ingresos, salidas y cobros en tiempo real' },
  { icon: ScanLine, titulo: 'Accesos por QR', texto: 'Propietarios registrados en segundos' },
  { icon: BarChart3, titulo: 'Reportes y pagos', texto: 'Todo el movimiento del conjunto en un lugar' },
]

/** Forma diagonal decorativa — misma del sidebar. */
function Diagonal() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-y-0 right-0 w-40 bg-gradient-to-br from-[#ffb020]/20 to-[#ff7a2f]/5
        [clip-path:polygon(40%_0,100%_0,100%_100%,0_100%)]"
    />
  )
}

function Logo({ className = 'w-14 h-14', icono = 26 }: { className?: string; icono?: number }) {
  return (
    <span className={`${className} rounded-full bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_24px_-8px_rgba(255,140,40,0.9)]`}>
      <Car size={icono} className="text-[#2a1600]" strokeWidth={2.4} />
    </span>
  )
}

function EnLinea() {
  return (
    <span className="inline-flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
      <span className="relative flex h-1.5 w-1.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
      </span>
      Sistema en línea
    </span>
  )
}

export default function LoginPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-[#161027] to-[#0d0a16]
      pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Luces de fondo */}
      <div className="pointer-events-none absolute -left-32 -top-32 w-[420px] h-[420px] rounded-full bg-[#ffb020]/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 w-[420px] h-[420px] rounded-full bg-fuchsia-500/10 blur-3xl" />

      <div className="relative min-h-dvh mx-auto w-full max-w-6xl grid lg:grid-cols-[1.1fr_1fr] items-center gap-8 lg:gap-16 px-4 sm:px-8 py-8 lg:py-12">
        {/* ── Marca (PC: panel izquierdo · móvil: encabezado) ── */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left">
          <Logo className="w-16 h-16 lg:w-20 lg:h-20" icono={30} />
          <h1 className="mt-5 text-2xl sm:text-3xl lg:text-5xl font-black text-white leading-tight tracking-tight">
            Agrupación Residencial
            <span className="block text-[#ffc966]">El Parque de las Flores</span>
          </h1>
          <p className="mt-3 text-[#b9b0d0] text-sm sm:text-base max-w-md">
            Sistema de gestión de parqueadero
          </p>
          <div className="mt-4"><EnLinea /></div>

          {/* Funciones — solo en pantallas grandes */}
          <ul className="hidden lg:block mt-10 w-full max-w-md space-y-2.5">
            {FUNCIONES.map(({ icon: Icon, titulo, texto }) => (
              <li key={titulo} className="flex items-center gap-4 rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3">
                <span className="w-11 h-11 rounded-xl bg-white/[0.07] flex items-center justify-center shrink-0">
                  <Icon size={20} className="text-[#ffb020]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{titulo}</p>
                  <p className="text-xs text-[#b9b0d0]">{texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Tarjeta de acceso ── */}
        <section className="w-full max-w-md mx-auto lg:mx-0 lg:justify-self-end">
          <div className="relative overflow-hidden rounded-3xl bg-[#1c1630] border border-white/10 p-6 sm:p-8
            shadow-[0_30px_70px_-30px_rgba(0,0,0,0.8)]">
            <Diagonal />
            <div className="relative">
              <h2 className="text-xl font-bold text-white">Iniciar sesión</h2>
              <p className="text-[#b9b0d0] text-sm mt-1 mb-6">Ingresa tus credenciales de acceso</p>
              <LoginForm />
            </div>
          </div>

          <p className="text-center lg:text-left text-[#8a80a6] text-xs mt-5 px-2">
            © {new Date().getFullYear()} El Parque de las Flores · Uso interno
          </p>
        </section>
      </div>
    </div>
  )
}

const CLASE_INPUT = `
  w-full h-12 pl-14 pr-4 rounded-2xl text-white
  bg-white/[0.05] border border-white/10
  placeholder:text-white/25
  hover:border-white/20
  focus:outline-none focus:border-[#ffb020]/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-[#ffb020]/15
  transition-all duration-150
`

function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(loginAction, null)
  const [verClave, setVerClave] = useState(false)

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="cedula" className="block text-sm font-semibold text-[#d6cfe8] mb-2">Cédula</label>
        <div className="relative">
          <span className="absolute left-1.5 top-1.5 w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center pointer-events-none">
            <IdCard size={18} className="text-[#b9b0d0]" />
          </span>
          <input
            id="cedula"
            name="cedula"
            type="text"
            autoComplete="username"
            placeholder="Número de cédula"
            required
            className={CLASE_INPUT}
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-semibold text-[#d6cfe8] mb-2">Contraseña</label>
        <div className="relative">
          <span className="absolute left-1.5 top-1.5 w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center pointer-events-none">
            <Lock size={18} className="text-[#b9b0d0]" />
          </span>
          <input
            id="password"
            name="password"
            type={verClave ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
            required
            className={`${CLASE_INPUT} pr-14`}
          />
          <button
            type="button"
            onClick={() => setVerClave(v => !v)}
            aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="absolute right-1.5 top-1.5 w-9 h-9 rounded-xl flex items-center justify-center text-[#b9b0d0]
              hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-[#ffb020]"
          >
            {verClave ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {/* Mensaje de error visible para el usuario */}
      {state?.error && (
        <div role="alert" className="flex items-start gap-3 px-3.5 py-3 bg-rose-500/10 border border-rose-400/25 rounded-2xl">
          <AlertCircle size={18} className="text-rose-300 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-200">{state.error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full h-12 mt-2 rounded-2xl text-[15px] font-bold text-[#2a1600]
          bg-gradient-to-r from-[#ffb020] to-[#ff8a2a]
          shadow-[0_12px_28px_-12px_rgba(255,140,40,0.9)]
          hover:brightness-105 active:scale-[0.98]
          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb020]
          transition-all duration-150 disabled:opacity-70 disabled:cursor-not-allowed
          flex items-center justify-center gap-2.5"
      >
        {pending
          ? <><span className="w-4 h-4 border-2 border-[#2a1600]/25 border-t-[#2a1600] rounded-full animate-spin" /> Entrando...</>
          : <><LogIn size={18} strokeWidth={2.5} /> Entrar</>}
      </button>
    </form>
  )
}