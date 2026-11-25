'use client'
// Cierra la sesión tras el tiempo sin actividad que define el admin (Configuración → Seguridad).
// Avisa un minuto antes y deja seguir conectado con un toque. 0 minutos = nunca cierra.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useConfig } from '@/lib/config-store'

export function InactividadGuard() {
  const minutos = useConfig().seguridad.inactividad_minutos
  const pathname = usePathname()
  const [aviso, setAviso] = useState(false)
  const reiniciar = useRef<() => void>(() => {})

  useEffect(() => {
    if (!minutos || pathname === '/login') { setAviso(false); return }
    let cierre: ReturnType<typeof setTimeout>
    let previo: ReturnType<typeof setTimeout> | undefined

    const salir = async () => {
      await createClient().auth.signOut()
      window.location.href = '/login?motivo=inactividad'
    }
    const armar = () => {
      clearTimeout(cierre); clearTimeout(previo)
      setAviso(false)
      cierre = setTimeout(salir, minutos * 60_000)
      if (minutos > 1) previo = setTimeout(() => setAviso(true), (minutos - 1) * 60_000)
    }
    reiniciar.current = armar
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const
    eventos.forEach(e => window.addEventListener(e, armar, { passive: true }))
    armar()
    return () => {
      clearTimeout(cierre); clearTimeout(previo)
      eventos.forEach(e => window.removeEventListener(e, armar))
    }
  }, [minutos, pathname])

  if (!aviso) return null
  return (
    <div role="alertdialog" aria-live="assertive"
      className="fixed z-[90] bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:w-[24rem]
        rounded-2xl border border-line bg-surface text-ink shadow-2xl p-4 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4">
      <p className="text-sm font-semibold flex-1">Tu sesión se cerrará en 1 minuto por inactividad.</p>
      <button onClick={() => reiniciar.current()}
        className="shrink-0 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black active:scale-95 transition-transform">
        Seguir conectado
      </button>
    </div>
  )
}
