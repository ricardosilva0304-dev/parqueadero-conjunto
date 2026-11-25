'use client'

// Login: fondo negro puro y solo lo esencial (nombre del conjunto + formulario).
// Los colores son fijos (no dependen del tema claro/oscuro de la aplicación).
// El Client Component usa useActionState para mostrar los errores que
// devuelve el server action login() (credenciales incorrectas, rate limit...).

import { useActionState, useEffect, useState } from 'react'
import { login } from './actions'
import { AlertCircle, IdCard, Lock, Eye, EyeOff, LogIn } from 'lucide-react'

type ActionState = { error?: string } | null

// Wrapper del server action compatible con useActionState
async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return login(formData) as Promise<ActionState>
}

export default function LoginPage() {
  return (
    <div
      className="min-h-dvh bg-black flex items-center justify-center px-4 sm:px-6
        pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
      style={{ colorScheme: 'dark' }}
    >
      {/* Mantiene negro todo el fondo (incluido el rebote de scroll en iPhone) aunque el tema sea claro */}
      <style>{`html, body { background: #000 !important; }`}</style>

      <main className="w-full max-w-md">
        {/* ── Nombre del conjunto ── */}
        <h1 className="text-center text-3xl sm:text-4xl font-black leading-[1.1] tracking-tight text-white">
          Agrupación Residencial
          <span className="block mt-1.5 text-[#a5f3fc]">El Parque de las Flores</span>
        </h1>

        {/* ── Formulario ── */}
        <div className="mt-8 sm:mt-10 rounded-3xl bg-[#0a0a0a] border border-white/10 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-white mb-6">Iniciar sesión</h2>
          <LoginForm />
        </div>
      </main>
    </div>
  )
}

const CLASE_INPUT = `
  w-full h-12 pl-14 pr-4 rounded-2xl text-white text-base
  bg-white/[0.05] border border-white/10
  placeholder:text-white/30
  hover:border-white/20
  focus:outline-none focus:border-brand/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-brand/15
  autofill:shadow-[inset_0_0_0_1000px_#141414] autofill:[-webkit-text-fill-color:#ffffff]
  transition-all duration-150
`

function LoginForm() {
  // Aviso cuando la sesión se cerró por inactividad (lo pone components/inactividad-guard.tsx)
  const [porInactividad, setPorInactividad] = useState(false)
  useEffect(() => { setPorInactividad(new URLSearchParams(window.location.search).get('motivo') === 'inactividad') }, [])

  const [state, action, pending] = useActionState<ActionState, FormData>(loginAction, null)
  const [verClave, setVerClave] = useState(false)

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="cedula" className="block text-sm font-semibold text-[#d4d4d4] mb-2">Cédula</label>
        <div className="relative">
          <span className="absolute left-1.5 top-1.5 w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center pointer-events-none">
            <IdCard size={18} className="text-[#a3a3a3]" />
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
        <label htmlFor="password" className="block text-sm font-semibold text-[#d4d4d4] mb-2">Contraseña</label>
        <div className="relative">
          <span className="absolute left-1.5 top-1.5 w-9 h-9 rounded-xl bg-white/[0.07] flex items-center justify-center pointer-events-none">
            <Lock size={18} className="text-[#a3a3a3]" />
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
            className="absolute right-1.5 top-1.5 w-9 h-9 rounded-xl flex items-center justify-center text-[#a3a3a3]
              hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-brand"
          >
            {verClave ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {porInactividad && !state?.error && (
        <div role="status" className="flex items-start gap-3 px-3.5 py-3 bg-white/[0.05] border border-white/10 rounded-2xl">
          <AlertCircle size={18} className="text-[#a5f3fc] shrink-0 mt-0.5" />
          <p className="text-sm text-[#d4d4d4]">Tu sesión se cerró por inactividad. Ingresa de nuevo.</p>
        </div>
      )}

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
        className="w-full h-12 mt-2 rounded-2xl text-[15px] font-bold text-brand-ink
          bg-gradient-to-r from-brand to-brand-2
          shadow-[0_12px_28px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)]
          hover:brightness-105 active:scale-[0.98]
          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand
          transition-all duration-150 disabled:opacity-70 disabled:cursor-not-allowed
          flex items-center justify-center gap-2.5"
      >
        {pending
          ? <><span className="w-4 h-4 border-2 border-brand-ink/25 border-t-brand-ink rounded-full animate-spin" /> Entrando...</>
          : <><LogIn size={18} strokeWidth={2.5} /> Entrar</>}
      </button>
    </form>
  )
}