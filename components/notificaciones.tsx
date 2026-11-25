'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, BellRing, Send, Trash2, X, Megaphone, CheckCheck, AlertTriangle, Clock, Wallet, Car } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { enviarNotificacion, eliminarNotificacion } from '@/app/notificaciones/actions'
import { reproducir } from '@/lib/sonidos'
import type { AlertaSistema } from '@/components/alertas-sistema'

export type Notificacion = {
  id: string
  mensaje: string
  prioridad: 'normal' | 'urgente'
  destinatario: 'vigilante' | 'todos' | 'admin'
  creado_por: string | null
  creado_por_nombre: string | null
  created_at: string
}

/** "hace 5 min", "hace 2 h", "18 nov." */
function hace(iso: string): string {
  const seg = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seg < 45) return 'ahora'
  if (seg < 3600) return `hace ${Math.round(seg / 60)} min`
  if (seg < 86400) return `hace ${Math.round(seg / 3600)} h`
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })
}

/**
 * Avisos en tiempo real. El admin envía; el vigilante los ve al instante (sin recargar)
 * gracias a Supabase Realtime sobre la tabla `notificaciones` (RLS decide quién ve qué).
 */
export function useNotificaciones(userId: string | null) {
  const supabase = useMemo(() => createClient(), [])
  const [items, setItems] = useState<Notificacion[]>([])
  const [leidas, setLeidas] = useState<Set<string>>(new Set())
  const [nueva, setNueva] = useState<Notificacion | null>(null)

  const cargar = useCallback(async () => {
    if (!userId) return
    const [{ data: n }, { data: l }] = await Promise.all([
      supabase.from('notificaciones').select('*').order('created_at', { ascending: false }).limit(40),
      supabase.from('notificaciones_lecturas').select('notificacion_id').eq('usuario_id', userId),
    ])
    setItems((n as Notificacion[]) ?? [])
    setLeidas(new Set((l ?? []).map((x: any) => x.notificacion_id)))
  }, [supabase, userId])

  useEffect(() => {
    if (!userId) return
    let canal: ReturnType<typeof supabase.channel> | null = null
    let cancelado = false

    cargar()
    // Aseguramos que Realtime use el token del usuario (si no, RLS filtraría los eventos).
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (cancelado) return
      if (session) await supabase.realtime.setAuth(session.access_token)
      canal = supabase
        .channel(`avisos_${userId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificaciones' }, (payload) => {
          const n = payload.new as Notificacion
          setItems(prev => (prev.some(p => p.id === n.id) ? prev : [n, ...prev].slice(0, 40)))
          if (n.creado_por !== userId) {
            setNueva(n)
            reproducir(n.prioridad === 'urgente' ? 'alerta' : 'aviso')
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'notificaciones' }, (payload) => {
          const id = (payload.old as any)?.id
          if (id) setItems(prev => prev.filter(p => p.id !== id))
        })
        .subscribe()
    })

    // Si el equipo estuvo dormido, al volver recuperamos lo que se perdió.
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      cancelado = true
      document.removeEventListener('visibilitychange', alVolver)
      if (canal) supabase.removeChannel(canal)
    }
  }, [supabase, userId, cargar])

  const sinLeer = useMemo(
    () => items.filter(n => !leidas.has(n.id) && n.creado_por !== userId),
    [items, leidas, userId]
  )
  const hayUrgente = sinLeer.some(n => n.prioridad === 'urgente')

  const marcarTodoLeido = useCallback(async () => {
    if (!userId || sinLeer.length === 0) return
    const ids = sinLeer.map(n => n.id)
    setLeidas(prev => new Set([...prev, ...ids]))
    await supabase.from('notificaciones_lecturas').upsert(
      ids.map(id => ({ usuario_id: userId, notificacion_id: id })),
      { onConflict: 'usuario_id,notificacion_id', ignoreDuplicates: true }
    )
  }, [supabase, userId, sinLeer])

  return { items, leidas, sinLeer, hayUrgente, nueva, cerrarAviso: () => setNueva(null), marcarTodoLeido }
}

/** Globo emergente cuando llega un aviso nuevo. */
export function AvisoEmergente({ aviso, onAbrir, onCerrar }: { aviso: Notificacion | null; onAbrir: () => void; onCerrar: () => void }) {
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(onCerrar, aviso.prioridad === 'urgente' ? 15000 : 8000)
    return () => clearTimeout(t)
  }, [aviso, onCerrar])

  if (!aviso) return null
  const urgente = aviso.prioridad === 'urgente'
  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed z-[80] top-[max(0.75rem,env(safe-area-inset-top))] right-3 left-[calc(var(--rail-w)+0.75rem)] sm:left-auto sm:w-[22rem]
        animate-in fade-in slide-in-from-top-4 duration-300"
    >
      <button
        onClick={onAbrir}
        className={`w-full text-left rounded-2xl border p-3.5 shadow-2xl backdrop-blur flex gap-3 items-start
          ${urgente ? 'bg-red-600 text-white border-red-400/50' : 'bg-surface text-ink border-line'}`}
      >
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0
          ${urgente ? 'bg-white/20' : 'bg-gradient-to-br from-brand to-brand-2 text-brand-ink'}`}>
          <BellRing size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-xs font-bold ${urgente ? 'text-white/80' : 'text-muted-ink'}`}>
            {urgente ? 'Aviso urgente' : 'Aviso nuevo'}{aviso.creado_por_nombre ? ` · ${aviso.creado_por_nombre}` : ''}
          </span>
          <span className="block text-sm font-semibold leading-snug mt-0.5 line-clamp-3">{aviso.mensaje}</span>
        </span>
        <span
          role="button"
          aria-label="Cerrar aviso"
          onClick={(e) => { e.stopPropagation(); onCerrar() }}
          className={`p-1 rounded-lg shrink-0 ${urgente ? 'hover:bg-white/15' : 'hover:bg-surface-3 text-muted-ink'}`}
        >
          <X size={15} />
        </span>
      </button>
    </div>
  )
}

type PanelProps = {
  abierto: boolean
  onCerrar: () => void
  esAdmin: boolean
  userId: string | null
  items: Notificacion[]
  leidas: Set<string>
  sinLeer: Notificacion[]
  onMarcarTodo: () => void
  alertas?: AlertaSistema[]
  alertasNuevas?: AlertaSistema[]
  onVerAlertas?: () => void
}

/** Panel de avisos que se abre junto al riel. El admin además puede redactar y enviar. */
export function PanelAvisos({ abierto, onCerrar, esAdmin, userId, items, leidas, sinLeer, onMarcarTodo, alertas = [], alertasNuevas = [], onVerAlertas }: PanelProps) {
  const [mensaje, setMensaje] = useState('')
  const [prioridad, setPrioridad] = useState<'normal' | 'urgente'>('normal')
  const [destinatario, setDestinatario] = useState<'vigilante' | 'todos'>('vigilante')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [, forzar] = useState(0)
  const cerrarRef = useRef<HTMLButtonElement>(null)

  // Al cerrar el panel, lo visto cuenta como leído.
  const alCerrar = () => { onMarcarTodo(); onVerAlertas?.(); onCerrar() }

  useEffect(() => { if (abierto) cerrarRef.current?.focus() }, [abierto])
  // Refresca los "hace X min" mientras está abierto
  useEffect(() => {
    if (!abierto) return
    const t = setInterval(() => forzar(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [abierto])
  useEffect(() => {
    if (!abierto) return
    const alEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') { onMarcarTodo(); onVerAlertas?.(); onCerrar() } }
    document.addEventListener('keydown', alEscape)
    return () => document.removeEventListener('keydown', alEscape)
  }, [abierto, onCerrar, onMarcarTodo, onVerAlertas])

  if (!abierto) return null

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true); setError('')
    const res = await enviarNotificacion({ mensaje, prioridad, destinatario })
    if (res.error) setError(res.error)
    else { setMensaje(''); setPrioridad('normal') }
    setEnviando(false)
  }

  return (
    <>
      <div onClick={alCerrar} className="fixed inset-y-0 right-0 left-[var(--rail-w)] z-[55] bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200" />
      <section
        role="dialog"
        aria-label="Avisos"
        className="fixed inset-y-0 left-[var(--rail-w)] z-[60] w-[min(24rem,calc(100vw-var(--rail-w)))] flex flex-col
          bg-surface text-ink border-r border-line shadow-2xl
          pt-[env(safe-area-inset-top)] animate-in slide-in-from-left-6 fade-in duration-200"
      >
        <header className="flex items-center gap-3 px-4 h-16 shrink-0 border-b border-line-soft">
          <span className="w-9 h-9 rounded-xl bg-tint-amber text-ember flex items-center justify-center shrink-0">
            <Megaphone size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-black text-base leading-tight">Avisos</h2>
            <p className="text-xs text-muted-ink">{sinLeer.length + alertasNuevas.length > 0 ? `${sinLeer.length + alertasNuevas.length} sin leer` : 'Todo al día'}</p>
          </div>
          {(sinLeer.length > 0 || alertasNuevas.length > 0) && (
            <button onClick={() => { onMarcarTodo(); onVerAlertas?.() }} title="Marcar todo como leído" aria-label="Marcar todo como leído"
              className="p-2 rounded-lg text-muted-ink hover:text-ink hover:bg-surface-3 transition-colors">
              <CheckCheck size={18} />
            </button>
          )}
          <button ref={cerrarRef} onClick={alCerrar} aria-label="Cerrar avisos"
            className="p-2 rounded-lg text-muted-ink hover:text-ink hover:bg-surface-3 transition-colors">
            <X size={18} />
          </button>
        </header>

        {esAdmin && (
          <form onSubmit={enviar} className="p-4 border-b border-line-soft space-y-3 shrink-0 bg-surface-2">
            <label htmlFor="aviso-mensaje" className="block text-xs font-bold text-ink-2">Enviar un aviso al equipo</label>
            <textarea
              id="aviso-mensaje"
              value={mensaje}
              onChange={e => setMensaje(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ej: Hoy no se permite el ingreso de domicilios por la portería norte."
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-line bg-surface text-ink placeholder:text-faint resize-none
                focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-line overflow-hidden text-xs font-semibold" role="group" aria-label="Prioridad">
                {(['normal', 'urgente'] as const).map(p => (
                  <button type="button" key={p} onClick={() => setPrioridad(p)} aria-pressed={prioridad === p}
                    className={`px-3 py-1.5 transition-colors ${prioridad === p
                      ? (p === 'urgente' ? 'bg-red-600 text-white' : 'bg-strong text-white')
                      : 'bg-surface text-muted-ink hover:bg-surface-3'}`}>
                    {p === 'normal' ? 'Normal' : 'Urgente'}
                  </button>
                ))}
              </div>
              <select value={destinatario} onChange={e => setDestinatario(e.target.value as any)} aria-label="Destinatarios"
                className="text-xs font-semibold rounded-lg border border-line bg-surface text-ink-2 px-2 py-1.5 focus:outline-none focus:border-brand">
                <option value="vigilante">Vigilantes</option>
                <option value="todos">Todos</option>
              </select>
              <button type="submit" disabled={enviando || !mensaje.trim()}
                className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-brand-ink
                  bg-gradient-to-r from-brand to-brand disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition">
                <Send size={14} /> {enviando ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
            {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
          </form>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto">
          {alertas.length > 0 && (
            <div className="border-b border-line-soft">
              <p className="px-4 pt-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink flex items-center gap-1.5">
                <AlertTriangle size={11} aria-hidden /> Alertas del sistema
              </p>
              <ul>
                {alertas.map(a => {
                  const Icono = a.tipo === 'pago_atrasado' ? Wallet : a.tipo === 'capacidad' ? Car : Clock
                  return (
                    <li key={a.id}>
                      <Link href={a.href} onClick={alCerrar}
                        className="px-4 py-3 flex gap-3 items-start hover:bg-surface-2 transition-colors">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0
                          ${a.alta ? 'bg-red-50 text-red-600 dark:text-red-300' : 'bg-amber-50 text-amber-600 dark:text-amber-300'}`}>
                          <Icono size={16} aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-ink leading-snug">{a.titulo}</span>
                          <span className="block text-xs text-muted-ink mt-0.5">{a.detalle}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {items.length === 0 && alertas.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-8 gap-2">
              <Bell size={28} className="text-fainter" />
              <p className="text-sm font-semibold text-ink-2">No hay avisos</p>
              <p className="text-xs text-muted-ink">
                {esAdmin ? 'Los avisos que envíes aparecerán aquí.' : 'Cuando el administrador envíe un aviso, lo verás aquí al instante.'}
              </p>
            </div>
          ) : items.length === 0 ? null : (
            <ul className="divide-y divide-line-soft">
              {items.map(n => {
                const propio = n.creado_por === userId
                const nuevo = !leidas.has(n.id) && !propio
                const urgente = n.prioridad === 'urgente'
                return (
                  <li key={n.id} className={`px-4 py-3.5 flex gap-3 ${nuevo ? 'bg-tint-amber' : ''}`}>
                    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${nuevo ? (urgente ? 'bg-red-500' : 'bg-brand') : 'bg-transparent'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-muted-ink">
                        {urgente && <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">URGENTE</span>}
                        <span className="truncate">{propio ? 'Tú' : (n.creado_por_nombre || 'Administración')}</span>
                        <span aria-hidden>·</span>
                        <span className="shrink-0">{hace(n.created_at)}</span>
                        {esAdmin && n.destinatario === 'todos' && <span className="shrink-0">· todos</span>}
                        {esAdmin && n.destinatario === 'admin' && <span className="shrink-0 px-1.5 py-0.5 rounded bg-tint-amber text-ember text-[10px] font-bold">REPORTE</span>}
                      </div>
                      <p className="text-sm text-ink leading-snug mt-1 whitespace-pre-wrap break-words">{n.mensaje}</p>
                    </div>
                    {esAdmin && (
                      <button onClick={() => eliminarNotificacion(n.id)} title="Eliminar aviso" aria-label="Eliminar aviso"
                        className="self-start p-1.5 rounded-lg text-faint hover:text-red-500 hover:bg-red-50 transition-colors">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </>
  )
}
