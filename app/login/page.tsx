import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { login } from './actions'
import { Car } from 'lucide-react'

export default async function LoginPage() {
  // Si ya tiene sesión, ir al dashboard
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect('/')

  return (
    <div className="min-h-dvh bg-[#0a0a0a] flex items-center justify-center p-4">
      {/* Fondo sutil */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-white/[0.02] rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-white/[0.015] rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <Car size={28} className="text-black" />
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight text-center leading-tight">
            Agrupación Residencial<br />
            <span className="text-white/70">El Parque de las Flores</span>
          </h1>
          <p className="text-white/40 text-sm mt-2">Sistema de gestión de parqueadero</p>
        </div>

        {/* Card de login */}
        <div className="bg-white/[0.06] border border-white/[0.1] rounded-2xl p-8 backdrop-blur-sm">
          <h2 className="text-lg font-semibold text-white mb-1">Iniciar sesión</h2>
          <p className="text-white/40 text-sm mb-6">Ingresa tus credenciales de acceso</p>

          <LoginForm />
        </div>

        <p className="text-center text-white/20 text-xs mt-6">
          © {new Date().getFullYear()} El Parque de las Flores · Uso interno
        </p>
      </div>
    </div>
  )
}

// Separar el form en un componente cliente
function LoginForm() {
  return (
    <form
      action={async (formData: FormData) => {
        'use server'
        const { login } = await import('./actions')
        const result = await login(formData)
        // Si hay error, se maneja en el cliente — por ahora redirect en actions
      }}
      className="space-y-4"
    >
      <div>
        <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-2">
          Cédula
        </label>
        <input
          name="cedula"
          type="text"
          placeholder="Número de cédula"
          required
          className="
            w-full px-4 py-3 rounded-xl text-sm text-white
            bg-white/[0.08] border border-white/[0.12]
            placeholder:text-white/25
            focus:outline-none focus:border-white/30 focus:bg-white/[0.10]
            transition-all duration-150
          "
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-2">
          Contraseña
        </label>
        <input
          name="password"
          type="password"
          placeholder="••••••••"
          required
          className="
            w-full px-4 py-3 rounded-xl text-sm text-white
            bg-white/[0.08] border border-white/[0.12]
            placeholder:text-white/25
            focus:outline-none focus:border-white/30 focus:bg-white/[0.10]
            transition-all duration-150
          "
        />
      </div>

      <button
        type="submit"
        className="
          w-full mt-2 py-3 px-4 rounded-xl text-sm font-semibold
          bg-white text-black
          hover:bg-white/90 active:scale-[0.98]
          transition-all duration-150
        "
      >
        Entrar
      </button>
    </form>
  )
}