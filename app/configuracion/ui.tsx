'use client'
// Piezas de interfaz compartidas por las pantallas de Configuración (admin y vigilante).

import { useState, useCallback } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'

export const inputCls = `w-full px-3.5 py-3 text-sm rounded-xl border border-line bg-surface text-ink placeholder:text-faint
  focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 transition-all disabled:opacity-60`
export const labelCls = 'block text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-1.5'

/** Tarjeta de una sección con su título */
export function Tarjeta({ titulo, descripcion, icono: Icono, children, className = '' }: {
  titulo: string; descripcion?: string; icono?: any; children: React.ReactNode; className?: string
}) {
  return (
    <section className={`rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] ${className}`}>
      <div className="flex items-start gap-3 px-4 sm:px-5 pt-4 sm:pt-5">
        {Icono && (
          <span className="w-10 h-10 rounded-xl bg-tint-amber text-ember flex items-center justify-center shrink-0"><Icono size={18} aria-hidden /></span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-black text-ink leading-tight">{titulo}</h2>
          {descripcion && <p className="mt-1 text-xs sm:text-sm text-muted-ink leading-snug">{descripcion}</p>}
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

export function Campo({ etiqueta, ayuda, children, className = '' }: { etiqueta: string; ayuda?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className={labelCls}>{etiqueta}</label>
      {children}
      {ayuda && <p className="mt-1.5 text-[11px] text-muted-ink leading-snug">{ayuda}</p>}
    </div>
  )
}

/** Interruptor accesible (activado / desactivado) */
export function Interruptor({ activo, onChange, titulo, descripcion, disabled }: {
  activo: boolean; onChange: (v: boolean) => void; titulo: string; descripcion?: string; disabled?: boolean
}) {
  return (
    <button type="button" role="switch" aria-checked={activo} disabled={disabled} onClick={() => onChange(!activo)}
      className="w-full flex items-center justify-between gap-4 text-left px-3.5 py-3 rounded-xl border border-line-soft bg-surface-2 hover:border-line transition-colors disabled:opacity-60">
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{titulo}</span>
        {descripcion && <span className="block text-xs text-muted-ink mt-0.5 leading-snug">{descripcion}</span>}
      </span>
      <span aria-hidden className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${activo ? 'bg-gradient-to-r from-brand to-brand-2' : 'bg-surface-3 border border-line'}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${activo ? 'left-[1.375rem]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

export type Mensaje = { ok: boolean; texto: string } | null

/** Estado de un guardado: ejecuta la acción, muestra "Guardado" o el error */
export function useGuardado() {
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  const ejecutar = useCallback(async (fn: () => Promise<{ error?: string } | void>, textoOk = 'Cambios guardados') => {
    setCargando(true); setMensaje(null)
    try {
      const res = await fn()
      setMensaje(res && 'error' in res && res.error ? { ok: false, texto: res.error } : { ok: true, texto: textoOk })
    } catch (e: any) {
      setMensaje({ ok: false, texto: e?.message || 'No se pudo guardar' })
    }
    setCargando(false)
    setTimeout(() => setMensaje(m => (m?.ok ? null : m)), 4000)
  }, [])
  return { cargando, mensaje, ejecutar, setMensaje }
}

export function MensajeEstado({ mensaje }: { mensaje: Mensaje }) {
  if (!mensaje) return null
  return (
    <p role={mensaje.ok ? 'status' : 'alert'}
      className={`flex items-start gap-1.5 text-xs font-bold ${mensaje.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
      {mensaje.ok ? <CheckCircle2 size={14} className="shrink-0 mt-px" /> : <AlertCircle size={14} className="shrink-0 mt-px" />}
      <span>{mensaje.texto}</span>
    </p>
  )
}

export function BotonGuardar({ cargando, onClick, texto = 'Guardar cambios', disabled, tipo = 'button' }: {
  cargando?: boolean; onClick?: () => void; texto?: string; disabled?: boolean; tipo?: 'button' | 'submit'
}) {
  return (
    <button type={tipo} onClick={onClick} disabled={cargando || disabled}
      className="h-12 px-6 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black
        shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50">
      {cargando ? 'Guardando…' : texto}
    </button>
  )
}

export function BotonSecundario({ children, onClick, disabled, peligro, className = '' }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; peligro?: boolean; className?: string
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`h-11 px-4 rounded-xl border text-sm font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2
        ${peligro ? 'border-red-100 text-red-500 hover:bg-red-50' : 'border-line text-ink-2 hover:bg-surface-2'} ${className}`}>
      {children}
    </button>
  )
}

export function Vacio({ icono: Icono, texto }: { icono: any; texto: string }) {
  return (
    <div className="py-12 flex flex-col items-center text-center gap-3 px-4">
      <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center"><Icono size={24} strokeWidth={1.5} className="text-faint" /></div>
      <p className="text-sm font-bold text-muted-ink">{texto}</p>
    </div>
  )
}
