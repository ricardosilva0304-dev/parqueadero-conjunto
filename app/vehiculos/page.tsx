'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { guardarVehiculo, eliminarVehiculo, getVehiculos, getApartamentosTitulares, getHistorialVehiculo, type VehiculoPayload } from './actions'
import { fmtHoraCol, fmtFechaTextoCol, hoyCol } from '@/lib/utils'
import { useConfig } from '@/lib/config-store'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2, Eye, X, AlertTriangle,
    QrCode, Download, UserRound, SlidersHorizontal, ChevronDown, ChevronRight, Building,
    ShieldCheck, Settings, Droplet, Tag, ScanLine, Phone,
    History, LogIn, LogOut, CalendarDays, Clock, Camera, Keyboard, Inbox,
} from 'lucide-react'
import QRCode from 'qrcode'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8', '1']
// La torre 1 solo tiene los apartamentos 101 a 105
const APTOS_TORRE_1 = ['101', '102', '103', '104', '105']

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-line
  focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand
  bg-surface placeholder:text-faint text-ink transition-all`
const labelClass = 'block text-xs font-bold text-muted-ink uppercase tracking-widest mb-1.5'

// ── Parser apartamento: acepta "5101" o "5-101" ────────────────
function parsearApto(txt: string): { torre: string; numero: string } | null {
    const s = txt.trim().replace(/\s/g, '')
    const guion = s.match(/^(\d)-(\d{2,3})$/)
    if (guion) return { torre: guion[1], numero: guion[2].padStart(3, '0') }
    const directo = s.match(/^(\d)(\d{2,3})$/)
    if (directo) return { torre: directo[1], numero: directo[2].padStart(3, '0') }
    return null
}
function labelApto(torre: string, numero: string) { return `T${torre} · ${numero}` }

type Vehiculo = {
    id: string; torre: string; numero: string; placa: string
    descripcion: string | null; tipo_vehiculo: string; relacion: string; activo: boolean
    codigos_qr?: { id: string; codigo: string }[]
}
type Titular = { torre: string; numero: string; titular_nombre: string | null; titular_telefono: string | null; titular_tipo: string | null }

// ── Ícono del tipo — solo lucide, sin emojis ───────────────────
function TipoIcon({ tipo, size = 16, className = '' }: { tipo: string; size?: number; className?: string }) {
    if (tipo === 'carro') return <Car size={size} className={className} strokeWidth={2} />
    if (tipo === 'bicicleta') return <Bike size={size} className={className} strokeWidth={2.4} />
    return <Bike size={size} className={className} strokeWidth={2} />
}

// Paleta de colores por tipo de vehículo — la misma que ya usamos en
// Accesos (azul = carro, violeta = moto); acá se suma ámbar para bici.
const TIPO_CFG: Record<string, { chip: string; accent: string; label: string; soft: string; text: string }> = {
    carro: { chip: 'bg-gradient-to-br from-brand to-brand-2 text-brand-ink', accent: 'bg-gradient-to-br from-brand to-brand-2', label: 'Carro', soft: 'bg-tint-amber', text: 'text-ember' },
    moto: { chip: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white', accent: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600', label: 'Moto', soft: 'bg-fuchsia-50', text: 'text-fuchsia-600 dark:text-fuchsia-300' },
    bicicleta: { chip: 'bg-gradient-to-br from-violet-500 to-violet-600 text-white', accent: 'bg-gradient-to-br from-violet-500 to-violet-600', label: 'Bicicleta', soft: 'bg-violet-50', text: 'text-violet-600 dark:text-violet-300' },
}

// ── Imagen QR (canvas), se ve de una vez, sin botón ────────────
function QRImage({ codigo, size = 96 }: { codigo: string; size?: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
        if (canvasRef.current) {
            QRCode.toCanvas(canvasRef.current, codigo, { width: size, margin: 1, color: { dark: '#0a0a0a', light: '#ffffff' } }).catch(() => { })
        }
    }, [codigo, size])
    return <canvas ref={canvasRef} className="rounded-lg" />
}

// ── Marca y color a partir de la descripción ("NISSAN GRIS") ──────
// No hay campos separados: se detecta el color por palabra conocida y el
// resto del texto se toma como marca/modelo.
const COLORES: Record<string, string> = {
    blanco: '#f8fafc', negro: '#111827', gris: '#9ca3af', plata: '#cbd5e1', plateado: '#cbd5e1',
    rojo: '#ef4444', azul: '#3b82f6', verde: '#22c55e', amarillo: '#facc15', naranja: '#f97316',
    cafe: '#92400e', marron: '#92400e', beige: '#d6c7a1', dorado: '#d4a017', vinotinto: '#7f1d1d',
    morado: '#8b5cf6', rosado: '#f472b6', rosa: '#f472b6', turquesa: '#14b8a6', bronce: '#b45309',
}
function parsearDescripcion(desc: string | null) {
    const texto = (desc || '').trim()
    if (!texto) return { marca: '', color: '', hex: undefined as string | undefined }
    const palabras = texto.split(/\s+/)
    const norm = (w: string) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    let idx = -1
    for (let i = palabras.length - 1; i >= 0; i--) {
        if (COLORES[norm(palabras[i])]) { idx = i; break }
    }
    if (idx === -1) return { marca: texto, color: '', hex: undefined }
    return {
        marca: palabras.filter((_, i) => i !== idx).join(' '),
        color: palabras[idx],
        hex: COLORES[norm(palabras[idx])],
    }
}

// ── Historial de entradas y salidas de un vehículo ─────────────
type AccesoVeh = {
    id: string; tipo_acceso: 'entrada' | 'salida'; metodo: 'camara' | 'manual'
    fecha_acceso: string; vigilante_nombre: string
}
const diaColDe = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })

function HistorialVehiculoModal({ v, onClose }: { v: Vehiculo | null; onClose: () => void }) {
    const [accesos, setAccesos] = useState<AccesoVeh[]>([])
    const [cargando, setCargando] = useState(false)
    const [error, setError] = useState('')
    const [cerrados, setCerrados] = useState<Record<string, boolean>>({})

    useEffect(() => {
        if (!v) return
        let vivo = true
        setCargando(true); setError(''); setAccesos([]); setCerrados({})
        getHistorialVehiculo(v.id)
            .then(d => { if (vivo) setAccesos(d as AccesoVeh[]) })
            .catch((e: any) => { if (vivo) setError(e?.message || 'No se pudo cargar el historial.') })
            .finally(() => { if (vivo) setCargando(false) })
        return () => { vivo = false }
    }, [v])

    // Agrupar por día (hora Colombia); más reciente primero
    const dias = useMemo(() => {
        const g: Record<string, AccesoVeh[]> = {}
        for (const a of accesos) (g[diaColDe(a.fecha_acceso)] ||= []).push(a)
        return Object.keys(g).sort((a, b) => b.localeCompare(a)).map(d => ({ dia: d, items: g[d] }))
    }, [accesos])

    const hoy = hoyCol()
    const entradas = accesos.filter(a => a.tipo_acceso === 'entrada').length
    const salidas = accesos.length - entradas

    return (
        <Dialog open={!!v} onOpenChange={o => { if (!o) onClose() }}>
            <DialogContent closeTone="light" className="sm:max-w-lg rounded-2xl border-line p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[90dvh] flex flex-col gap-0">
                <DialogHeader className="px-5 pt-5 pb-4 pr-14 bg-header shrink-0">
                    <DialogTitle className="text-base font-black text-white flex items-center gap-2">
                        <History size={16} className="text-brand" /> Historial de accesos
                    </DialogTitle>
                    {v && (
                        <p className="text-xs text-white/60 mt-0.5">
                            <span className="font-mono font-bold text-white/90">{v.placa}</span> · {labelApto(v.torre, v.numero)}
                            {!cargando && !error && <> · {entradas} entrada{entradas !== 1 ? 's' : ''} · {salidas} salida{salidas !== 1 ? 's' : ''}</>}
                        </p>
                    )}
                </DialogHeader>

                <div className="flex-1 overflow-y-auto bg-app p-3 sm:p-4 space-y-2.5 min-h-[200px]">
                    {cargando ? (
                        <div className="flex items-center justify-center py-14">
                            <div className="w-8 h-8 rounded-full border-2 border-line border-t-brand-2 animate-spin" />
                        </div>
                    ) : error ? (
                        <p className="text-sm text-red-600 dark:text-red-400 text-center py-10">{error}</p>
                    ) : dias.length === 0 ? (
                        <div className="flex flex-col items-center py-12 gap-2 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-surface border border-line-soft flex items-center justify-center">
                                <Inbox size={24} strokeWidth={1.5} className="text-[#d3cbe6]" />
                            </div>
                            <p className="text-sm font-bold text-muted-ink">Sin entradas ni salidas registradas</p>
                            <p className="text-xs text-faint px-6">Aparecerán aquí cuando se escanee el QR de este vehículo.</p>
                        </div>
                    ) : dias.map(({ dia, items }, i) => {
                        const abierto = cerrados[dia] === undefined ? (i === 0 || dia === hoy) : !cerrados[dia]
                        const esHoy = dia === hoy
                        const ent = items.filter(a => a.tipo_acceso === 'entrada').length
                        return (
                            <div key={dia} className={`rounded-2xl border overflow-hidden bg-surface ${esHoy ? 'border-header/25 shadow-sm' : 'border-line-soft'}`}>
                                <button type="button" onClick={() => setCerrados(c => ({ ...c, [dia]: abierto }))}
                                    className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors ${esHoy ? 'bg-header' : 'hover:bg-surface-2'}`}>
                                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${esHoy ? 'bg-white/15' : 'bg-app'}`}>
                                        <CalendarDays size={15} className={esHoy ? 'text-white' : 'text-muted-ink'} />
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className={`block text-sm font-bold capitalize truncate ${esHoy ? 'text-white' : 'text-ink'}`}>
                                            {fmtFechaTextoCol(dia, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                            {esHoy && <span className="ml-2 align-middle px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold uppercase tracking-wider">Hoy</span>}
                                        </span>
                                        <span className={`block text-[11px] mt-0.5 ${esHoy ? 'text-white/55' : 'text-muted-ink'}`}>
                                            {ent} entrada{ent !== 1 ? 's' : ''} · {items.length - ent} salida{items.length - ent !== 1 ? 's' : ''}
                                        </span>
                                    </span>
                                    <ChevronDown size={16} className={`shrink-0 transition-transform ${abierto ? 'rotate-180' : ''} ${esHoy ? 'text-white/60' : 'text-faint'}`} />
                                </button>

                                {abierto && (
                                    <ul className="divide-y divide-line-soft border-t border-line-soft">
                                        {items.map(a => {
                                            const entrada = a.tipo_acceso === 'entrada'
                                            return (
                                                <li key={a.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                                    <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${entrada ? 'bg-emerald-50 text-emerald-600 dark:text-emerald-400' : 'bg-app text-ink-2'}`}>
                                                        {entrada ? <LogIn size={16} strokeWidth={2.4} /> : <LogOut size={16} strokeWidth={2.4} />}
                                                    </span>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-black text-ink uppercase tracking-wide">{entrada ? 'Entrada' : 'Salida'}</p>
                                                        <p className="text-[11px] text-muted-ink truncate flex items-center gap-1">
                                                            <ShieldCheck size={11} className="shrink-0" />
                                                            <span className="truncate uppercase">{a.vigilante_nombre}</span>
                                                        </p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <p className="text-sm font-bold text-ink tabular-nums flex items-center gap-1 justify-end">
                                                            <Clock size={12} className="text-faint" />{fmtHoraCol(a.fecha_acceso)}
                                                        </p>
                                                        <p className="text-[10px] font-semibold text-faint flex items-center gap-1 justify-end">
                                                            {a.metodo === 'camara' ? <Camera size={10} /> : <Keyboard size={10} />}
                                                            {a.metodo === 'camara' ? 'QR' : 'Manual'}
                                                        </p>
                                                    </div>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </div>
                        )
                    })}
                </div>
            </DialogContent>
        </Dialog>
    )
}

// ── Placa: solo las letras, con el ícono del tipo de vehículo ──
function PlacaVeh({ placa, tipo, grande = false }: { placa: string; tipo: string; grande?: boolean }) {
    const t = TIPO_CFG[tipo] ? tipo : 'carro'
    const cfg = TIPO_CFG[t]
    return (
        <span className={`inline-flex items-center min-w-0 max-w-full ${grande ? 'gap-4' : 'gap-3'}`}>
            <span className={`shrink-0 flex items-center justify-center ${cfg.soft} ${cfg.text}
                ${grande ? 'w-16 h-16 rounded-2xl' : 'w-11 h-11 rounded-xl'}`}>
                <TipoIcon tipo={t} size={grande ? 30 : 21} />
            </span>
            <span className="min-w-0 text-left">
                <span className={`block font-black text-ink leading-none truncate tracking-[0.08em] ${grande ? 'text-[34px]' : 'text-lg'}`}>
                    {placa}
                </span>
                <span className={`block font-extrabold uppercase text-muted-ink ${grande ? 'mt-2 text-xs tracking-[0.16em]' : 'mt-1.5 text-[10px] tracking-[0.14em]'}`}>
                    {cfg.label}
                </span>
            </span>
        </span>
    )
}

function ChipRelacion({ relacion }: { relacion: string }) {
    const prop = relacion === 'propietario'
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shrink-0
            ${prop ? 'bg-tint-amber text-ember' : 'bg-fuchsia-50 text-fuchsia-600 dark:text-fuchsia-300'}`}>
            {prop ? <ShieldCheck size={10} aria-hidden /> : <Settings size={10} aria-hidden />}
            {relacion}
        </span>
    )
}

function Dato({ icon: Icon, label, children, className = '' }: { icon: any; label: string; children: React.ReactNode; className?: string }) {
    return (
        <div className={`rounded-2xl border border-line-soft bg-surface px-3.5 py-3 min-w-0 ${className}`}>
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-ink leading-none">
                <Icon size={12} className="text-ember shrink-0" aria-hidden /> {label}
            </p>
            <div className="mt-1.5 text-sm font-extrabold text-ink break-words leading-snug">{children}</div>
        </div>
    )
}

// Opción de la lista de filtros (con contador)
function OpcionFiltro({ activo, onClick, children, cuenta }: { activo: boolean; onClick: () => void; children: React.ReactNode; cuenta: number }) {
    return (
        <button type="button" onClick={onClick} aria-pressed={activo}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-bold text-left transition-all
                ${activo ? 'bg-tint-amber text-ink ring-1 ring-brand/40' : 'text-ink-2 hover:bg-surface-2'}`}>
            <span className="flex items-center gap-2 min-w-0 truncate">{children}</span>
            <span className={`shrink-0 text-[11px] font-black tabular-nums px-1.5 py-0.5 rounded-md ${activo ? 'bg-brand text-brand-ink' : 'bg-surface-3 text-muted-ink'}`}>{cuenta}</span>
        </button>
    )
}

// ── Fila de la tabla de vehículos ───────────────────────────────
// En PC: columnas (placa · marca/color · apto · propietario · acciones).
// En celular/tablet: bloque de tres líneas; las acciones están en el panel de detalle.
function FilaVehiculo({ v, titular, isAdmin, activa, onAbrir, onHistorial, onEdit, onDelete }: {
    v: Vehiculo; titular?: Titular; isAdmin: boolean; activa: boolean
    onAbrir: () => void
    onHistorial: () => void
    onEdit: () => void
    onDelete: () => void
}) {
    const { marca, color, hex } = parsearDescripcion(v.descripcion)
    const btn = 'w-9 h-9 rounded-lg flex items-center justify-center text-ink-2 hover:bg-surface-3 transition-colors'
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onAbrir}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir() } }}
            aria-label={`Ver pase del vehículo ${v.placa}`}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 cursor-pointer outline-none transition-colors
                lg:grid-cols-[13rem_minmax(0,1fr)_6.5rem_minmax(0,1.3fr)_10.5rem] lg:gap-x-4 lg:py-3
                focus-visible:bg-surface-2 ${activa ? 'bg-tint-amber' : 'hover:bg-surface-2'}`}
        >
            {/* Placa */}
            <div className="col-start-1 row-start-1 min-w-0 lg:col-start-auto lg:row-start-auto">
                <PlacaVeh placa={v.placa} tipo={v.tipo_vehiculo} />
            </div>

            {/* Marca y color */}
            <div className="col-span-2 row-start-3 min-w-0 lg:col-span-1 lg:row-start-auto">
                <p className="text-sm font-bold text-ink truncate flex items-center gap-1.5">
                    <Tag size={12} className="text-faint shrink-0 lg:hidden" aria-hidden />
                    <span className="truncate">{marca || 'Sin marca'}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-ink truncate">
                    {hex && <span aria-hidden className="inline-block w-2.5 h-2.5 rounded-full border border-black/15 shrink-0" style={{ background: hex }} />}
                    <span className="truncate capitalize">{color || 'Sin color'}</span>
                </p>
            </div>

            {/* Apartamento */}
            <div className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-3 text-xs font-black text-ink-2 tabular-nums whitespace-nowrap">
                    {labelApto(v.torre, v.numero)}
                </span>
            </div>

            {/* Propietario */}
            <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
                <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink leading-tight min-w-0">
                    <UserRound size={14} className="text-muted-ink shrink-0" aria-hidden />
                    <span className="truncate">{titular?.titular_nombre || <span className="text-fainter font-semibold">Sin propietario registrado</span>}</span>
                </p>
                <div className="mt-1"><ChipRelacion relacion={v.relacion} /></div>
            </div>

            {/* Acciones (solo PC) */}
            <div className="hidden lg:flex items-center justify-end gap-0.5" onClick={e => e.stopPropagation()}>
                <button type="button" onClick={onAbrir} title="Ver pase y QR" aria-label="Ver pase y QR" className={`${btn} hover:text-ember`}><QrCode size={16} /></button>
                <button type="button" onClick={onHistorial} title="Entradas y salidas" aria-label="Ver entradas y salidas" className={`${btn} hover:text-ember`}><History size={16} /></button>
                {isAdmin && (
                    <>
                        <button type="button" onClick={onEdit} title="Editar" aria-label="Editar vehículo" className={`${btn} hover:text-ember`}><Pencil size={15} /></button>
                        <button type="button" onClick={onDelete} title="Eliminar" aria-label="Eliminar vehículo" className={`${btn} hover:text-red-600 hover:bg-red-50`}><Trash2 size={15} /></button>
                    </>
                )}
            </div>
        </div>
    )
}

export default function VehiculosPage() {
    const [esAdminReal, setIsAdmin] = useState(false)
    // El admin gestiona siempre; el vigilante solo si el admin activó «Gestionar vehículos y QR»
    const permisosCfg = useConfig().permisos
    const isAdmin = esAdminReal || permisosCfg.gestionar_vehiculos
    const [perfilListo, setPerfilListo] = useState(false)
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([])
    const [titulares, setTitulares] = useState<Titular[]>([])
    const [cargando, setCargando] = useState(true)

    // Búsqueda unificada + filtros
    const [busqueda, setBusqueda] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<'todos' | 'carro' | 'moto' | 'bicicleta'>('todos')
    const [filtroRelacion, setFiltroRelacion] = useState<'todos' | 'propietario' | 'arrendatario'>('todos')
    const [filtroTorre, setFiltroTorre] = useState<'todas' | string>('todas')
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false) // panel de filtros en celular/tablet

    // Pase del vehículo (panel lateral). Se guarda el id para que se actualice si el vehículo cambia.
    const [selId, setSelId] = useState<string | null>(null)

    // Modal CRUD
    const [modalOpen, setModalOpen] = useState(false)
    const [editando, setEditando] = useState<Vehiculo | null>(null)
    const [confirmEliminar, setConfirmEliminar] = useState<Vehiculo | null>(null)
    const [historialDe, setHistorialDe] = useState<Vehiculo | null>(null)
    const [form, setForm] = useState<Omit<VehiculoPayload, 'id'>>({ torre: '', numero: '', placa: '', descripcion: '', tipo_vehiculo: 'carro', relacion: 'propietario' })
    const [busquedaAptoForm, setBusquedaAptoForm] = useState('')
    const [aptoError, setAptoError] = useState('')
    const [guardando, setGuardando] = useState(false)

    const supabase = useRef(createClient()).current

    const cargarVehiculos = useCallback(async () => {
        const [vh, tit] = await Promise.all([getVehiculos(), getApartamentosTitulares()])
        setVehiculos(vh as Vehiculo[])
        setTitulares(tit as Titular[])
        setCargando(false)
    }, [])

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (!session?.user) { setPerfilListo(true); return }
            supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
                .then(({ data }) => { setIsAdmin(data?.rol === 'admin'); setPerfilListo(true) })
        })
        cargarVehiculos()
        const ch = supabase.channel('vehiculos_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'vehiculos_residentes' }, cargarVehiculos)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'apartamentos' }, cargarVehiculos)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [cargarVehiculos])

    const titularDe = useCallback((torre: string, numero: string) =>
        titulares.find(t => t.torre === torre && t.numero === numero), [titulares])

    // ── Búsqueda + filtro + orden (todo en cliente, instantáneo) ──
    const vehiculosFiltrados = useMemo(() => {
        const q = busqueda.trim()
        const parsedApto = q ? parsearApto(q) : null
        const qLower = q.toLowerCase()
        const qPlaca = q.toUpperCase().replace(/[^A-Z0-9]/g, '')

        let lista = vehiculos.filter(v => {
            if (filtroTipo !== 'todos' && v.tipo_vehiculo !== filtroTipo) return false
            if (filtroRelacion !== 'todos' && v.relacion !== filtroRelacion) return false
            if (filtroTorre !== 'todas' && v.torre !== filtroTorre) return false
            if (!q) return true
            if (parsedApto) return v.torre === parsedApto.torre && v.numero === parsedApto.numero
            const tit = titularDe(v.torre, v.numero)
            const matchPlaca = v.placa.replace(/[^A-Z0-9]/g, '').includes(qPlaca)
            const matchNombre = tit?.titular_nombre?.toLowerCase().includes(qLower)
            const matchDesc = v.descripcion?.toLowerCase().includes(qLower)
            return matchPlaca || matchNombre || matchDesc
        })

        lista = [...lista].sort((a, b) => {
            const ta = TORRES.indexOf(a.torre), tb = TORRES.indexOf(b.torre)
            if (ta !== tb) return ta - tb
            if (a.numero !== b.numero) return a.numero.localeCompare(b.numero)
            return a.placa.localeCompare(b.placa)
        })
        return lista
    }, [vehiculos, busqueda, filtroTipo, filtroRelacion, filtroTorre, titularDe])

    // Agrupar por torre para las secciones
    const gruposPorTorre = useMemo(() => {
        const grupos: Record<string, Vehiculo[]> = {}
        for (const v of vehiculosFiltrados) {
            if (!grupos[v.torre]) grupos[v.torre] = []
            grupos[v.torre].push(v)
        }
        return TORRES.filter(t => grupos[t]?.length).map(t => ({ torre: t, items: grupos[t] }))
    }, [vehiculosFiltrados])

    const filtrosActivos = (filtroTipo !== 'todos' ? 1 : 0) + (filtroRelacion !== 'todos' ? 1 : 0) + (filtroTorre !== 'todas' ? 1 : 0)
    const hayFiltros = !!busqueda || filtrosActivos > 0
    const limpiarFiltros = () => { setBusqueda(''); setFiltroTipo('todos'); setFiltroRelacion('todos'); setFiltroTorre('todas') }

    // ── Modal nuevo/editar ──────────────────────────────────────
    const abrirNuevo = () => {
        setEditando(null); setBusquedaAptoForm(''); setAptoError('')
        setForm({ torre: '', numero: '', placa: '', descripcion: '', tipo_vehiculo: 'carro', relacion: 'propietario' })
        setModalOpen(true)
    }
    const abrirEditar = (v: Vehiculo) => {
        setEditando(v); setBusquedaAptoForm(`${v.torre}${v.numero}`); setAptoError('')
        setForm({ torre: v.torre, numero: v.numero, placa: v.placa, descripcion: v.descripcion || '', tipo_vehiculo: v.tipo_vehiculo, relacion: v.relacion })
        setModalOpen(true)
    }
    const resolverApto = (): { torre: string; numero: string } | null => {
        const parsed = parsearApto(busquedaAptoForm)
        if (!parsed) { setAptoError('Formato inválido. Usa 5101 o 5-101'); return null }
        if (!TORRES.includes(parsed.torre)) { setAptoError(`Torre "${parsed.torre}" no existe`); return null }
        if (parsed.torre === '1' && !APTOS_TORRE_1.includes(parsed.numero)) { setAptoError('La torre 1 solo tiene los aptos 101 a 105'); return null }
        setForm(f => ({ ...f, torre: parsed.torre, numero: parsed.numero }))
        setAptoError('')
        return parsed
    }
    const handleGuardar = async (e: React.FormEvent) => {
        e.preventDefault()
        const apto = resolverApto()
        if (!apto || !form.placa.trim()) return
        setGuardando(true)
        try {
            await guardarVehiculo({ ...form, torre: apto.torre, numero: apto.numero, id: editando?.id })
            setModalOpen(false); cargarVehiculos()
        } catch (err: any) { alert(err.message) }
        finally { setGuardando(false) }
    }
    const handleEliminar = async () => {
        if (!confirmEliminar) return
        try {
            await eliminarVehiculo(confirmEliminar.id)
            if (selId === confirmEliminar.id) setSelId(null)
            setConfirmEliminar(null); cargarVehiculos()
        }
        catch (err: any) { alert(err.message) }
    }

    const resumen = {
        total: vehiculos.length,
        carros: vehiculos.filter(v => v.tipo_vehiculo === 'carro').length,
        motos: vehiculos.filter(v => v.tipo_vehiculo === 'moto').length,
        bicis: vehiculos.filter(v => v.tipo_vehiculo === 'bicicleta').length,
    }


    const cuenta = (fn: (v: Vehiculo) => boolean) => vehiculos.filter(fn).length

    // Vehículo del pase abierto (se relee de la lista para reflejar ediciones)
    const selV = selId ? vehiculos.find(v => v.id === selId) : undefined
    const selTitular = selV ? titularDe(selV.torre, selV.numero) : undefined
    const selDesc = selV ? parsearDescripcion(selV.descripcion) : null
    const selQr = selV?.codigos_qr?.[0]
    const cerrarPase = () => setSelId(null)

    const descargarQR = (v: Vehiculo) => {
        const cv = document.getElementById(`qr-veh-${v.id}`)?.querySelector('canvas') as HTMLCanvasElement
        if (cv) { const a = document.createElement('a'); a.download = `qr-${v.placa}.png`; a.href = cv.toDataURL(); a.click() }
    }

    // Con el pase abierto: Escape lo cierra y la página de atrás no se desplaza
    const paseVisible = !!selV
    useEffect(() => {
        if (!paseVisible) return
        const previo = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const alTecla = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !modalOpen && !confirmEliminar && !historialDe) setSelId(null)
        }
        document.addEventListener('keydown', alTecla)
        return () => { document.body.style.overflow = previo; document.removeEventListener('keydown', alTecla) }
    }, [paseVisible, modalOpen, confirmEliminar, historialDe])

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">

                <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

                    {/* ══ ENCABEZADO ══ */}
                    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0">
                            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                                <QrCode size={13} aria-hidden /> Registro de vehículos
                            </p>
                            <div className="mt-1.5 flex items-center gap-3 flex-wrap">
                                <h1 className="text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Vehículos</h1>
                                {perfilListo && !isAdmin && (
                                    <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-line text-[11px] font-bold text-ink-2 uppercase tracking-wide">
                                        <Eye size={11} /> Solo lectura
                                    </span>
                                )}
                            </div>
                            <p className="mt-2 text-sm text-muted-ink">
                                <span className="font-bold text-ink tabular-nums">{resumen.total}</span> registrados ·{' '}
                                <span className="font-bold text-ink tabular-nums">{resumen.carros}</span> carros ·{' '}
                                <span className="font-bold text-ink tabular-nums">{resumen.motos}</span> motos ·{' '}
                                <span className="font-bold text-ink tabular-nums">{resumen.bicis}</span> bicis
                                {isAdmin && <span className="hidden sm:inline"> · cada vehículo genera su QR automáticamente</span>}
                            </p>
                        </div>

                        <div className="flex items-center gap-2.5 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[26rem]">
                                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar por apto (5-101), placa o propietario…"
                                    aria-label="Buscar vehículo"
                                    className="w-full pl-10 pr-10 py-3 text-sm rounded-2xl border border-line bg-surface text-ink
                                        focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 placeholder:text-faint transition-all"
                                />
                                {busqueda && (
                                    <button onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                                        <X size={15} />
                                    </button>
                                )}
                            </div>
                            <button onClick={() => setFiltrosAbiertos(v => !v)} aria-expanded={filtrosAbiertos}
                                className={`lg:hidden relative shrink-0 w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors
                                    ${filtrosAbiertos || filtrosActivos > 0 ? 'bg-header text-white border-header' : 'bg-surface border-line text-ink-2'}`}
                                aria-label="Filtros">
                                <SlidersHorizontal size={18} />
                                {filtrosActivos > 0 && (
                                    <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-brand text-brand-ink text-[11px] font-black flex items-center justify-center ring-2 ring-[var(--color-app)]">{filtrosActivos}</span>
                                )}
                            </button>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="shrink-0 h-12 flex items-center justify-center gap-2 px-4 rounded-2xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black hover:brightness-105 active:scale-[0.97] transition-all shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)]">
                                    <Plus size={17} />
                                    <span className="hidden sm:inline">Registrar vehículo</span>
                                </button>
                            )}
                        </div>
                    </header>

                    {/* Tipo rápido (celular/tablet) */}
                    <div role="tablist" aria-label="Tipo de vehículo" className="lg:hidden grid grid-cols-4 gap-0.5 bg-surface border border-line rounded-2xl p-1">
                        {([['todos', 'Todos'], ['carro', 'Carros'], ['moto', 'Motos'], ['bicicleta', 'Bicis']] as const).map(([val, label]) => (
                            <button key={val} role="tab" aria-selected={filtroTipo === val} onClick={() => setFiltroTipo(val)}
                                className={`px-2 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all
                                    ${filtroTipo === val ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}>
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-col lg:flex-row lg:items-start gap-4">

                        {/* ══ FILTROS ══ (columna fija en PC; panel desplegable en celular/tablet) */}
                        <aside aria-label="Filtros"
                            className={`${filtrosAbiertos ? 'block' : 'hidden'} lg:block lg:w-60 xl:w-64 lg:shrink-0 lg:sticky lg:top-4
                                rounded-2xl border border-line bg-surface p-3.5 space-y-5 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]`}>
                            <div>
                                <p className="px-1 mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Torre</p>
                                <div className="space-y-0.5">
                                    <OpcionFiltro activo={filtroTorre === 'todas'} onClick={() => setFiltroTorre('todas')} cuenta={vehiculos.length}>Todas las torres</OpcionFiltro>
                                    {TORRES.map(t => (
                                        <OpcionFiltro key={t} activo={filtroTorre === t} onClick={() => setFiltroTorre(t)} cuenta={cuenta(v => v.torre === t)}>
                                            <Building size={14} className="shrink-0 text-faint" aria-hidden /> Torre {t}
                                        </OpcionFiltro>
                                    ))}
                                </div>
                            </div>

                            <div className="hidden lg:block">
                                <p className="px-1 mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Tipo</p>
                                <div className="space-y-0.5">
                                    <OpcionFiltro activo={filtroTipo === 'todos'} onClick={() => setFiltroTipo('todos')} cuenta={vehiculos.length}>Todos</OpcionFiltro>
                                    {(['carro', 'moto', 'bicicleta'] as const).map(t => (
                                        <OpcionFiltro key={t} activo={filtroTipo === t} onClick={() => setFiltroTipo(t)} cuenta={cuenta(v => v.tipo_vehiculo === t)}>
                                            <TipoIcon tipo={t} size={14} className="shrink-0 text-faint" /> {TIPO_CFG[t].label}s
                                        </OpcionFiltro>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <p className="px-1 mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Relación con el apto</p>
                                <div className="space-y-0.5">
                                    <OpcionFiltro activo={filtroRelacion === 'todos'} onClick={() => setFiltroRelacion('todos')} cuenta={vehiculos.length}>Todas</OpcionFiltro>
                                    <OpcionFiltro activo={filtroRelacion === 'propietario'} onClick={() => setFiltroRelacion('propietario')} cuenta={cuenta(v => v.relacion === 'propietario')}>Propietario</OpcionFiltro>
                                    <OpcionFiltro activo={filtroRelacion === 'arrendatario'} onClick={() => setFiltroRelacion('arrendatario')} cuenta={cuenta(v => v.relacion === 'arrendatario')}>Arrendatario</OpcionFiltro>
                                </div>
                            </div>

                            {hayFiltros && (
                                <button onClick={limpiarFiltros}
                                    className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-line text-xs font-bold text-ink-2 hover:text-red-500 hover:bg-surface-2 transition-colors">
                                    <X size={13} /> Limpiar filtros
                                </button>
                            )}
                        </aside>

                        {/* ══ TABLA ══ */}
                        <section aria-label="Vehículos registrados" className="flex-1 min-w-0 rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
                            <div className="px-4 py-3 bg-header flex items-center justify-between gap-3">
                                <p className="text-sm font-black text-white">
                                    {cargando ? <span className="animate-pulse">Cargando…</span>
                                        : vehiculosFiltrados.length === 0 ? 'Sin resultados'
                                            : `${vehiculosFiltrados.length} vehículo${vehiculosFiltrados.length !== 1 ? 's' : ''}${hayFiltros ? ' encontrados' : ''}`}
                                </p>
                                {hayFiltros && (
                                    <button onClick={limpiarFiltros} className="text-xs font-bold text-white/70 hover:text-white flex items-center gap-1 transition-colors">
                                        <X size={12} /> Limpiar
                                    </button>
                                )}
                            </div>

                            {gruposPorTorre.length > 0 && (
                                <>
                                    <div className="hidden lg:grid grid-cols-[13rem_minmax(0,1fr)_6.5rem_minmax(0,1.3fr)_10.5rem] gap-x-4 px-4 py-2.5 border-b border-line-soft bg-surface-2
                                        text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">
                                        <span>Placa</span>
                                        <span>Marca y color</span>
                                        <span>Apto</span>
                                        <span>Propietario</span>
                                        <span className="text-right">Acciones</span>
                                    </div>
                                    {gruposPorTorre.map(({ torre, items }) => (
                                        <div key={torre}>
                                            <div className="flex items-center gap-2 px-4 py-2 bg-surface-2 border-y border-line-soft first:border-t-0">
                                                <Building size={13} className="text-ember" aria-hidden />
                                                <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink-2">Torre {torre}</h3>
                                                <span className="text-[11px] font-black text-muted-ink bg-surface-3 px-1.5 py-0.5 rounded-md tabular-nums">{items.length}</span>
                                            </div>
                                            <div className="divide-y divide-line-soft">
                                                {items.map(v => (
                                                    <FilaVehiculo key={v.id} v={v} titular={titularDe(v.torre, v.numero)} isAdmin={isAdmin}
                                                        activa={selId === v.id}
                                                        onAbrir={() => setSelId(v.id)}
                                                        onHistorial={() => setHistorialDe(v)}
                                                        onEdit={() => abrirEditar(v)}
                                                        onDelete={() => setConfirmEliminar(v)} />
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </>
                            )}

                            {/* Estado vacío */}
                            {!cargando && vehiculosFiltrados.length === 0 && (
                                <div className="py-16 flex flex-col items-center text-center px-4">
                                    <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center mb-4">
                                        <Car size={32} strokeWidth={1.2} className="text-faint" />
                                    </div>
                                    <p className="font-bold text-ink mb-1">Sin resultados</p>
                                    <p className="text-sm text-muted-ink mb-5">Prueba cambiando la búsqueda o los filtros</p>
                                    <button onClick={limpiarFiltros}
                                        className="px-4 py-2 rounded-xl border border-line text-sm text-ink-2 hover:bg-surface-2 transition-colors mb-3">
                                        Ver todos
                                    </button>
                                    {isAdmin && (
                                        <button onClick={abrirNuevo}
                                            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black hover:brightness-105 active:scale-[0.97] transition-all shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)]">
                                            <Plus size={16} /> Registrar vehículo
                                        </button>
                                    )}
                                </div>
                            )}
                        </section>
                    </div>
                </main>
            </div>

            {/* ══ PASE DEL VEHÍCULO (panel lateral) ══
                Celular: hoja que sube desde abajo · Tablet y PC: panel que entra por la derecha */}
            {selV && (
                <>
                    <div onClick={cerrarPase} aria-hidden className="fixed inset-0 z-[47] bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200" />
                    <aside role="dialog" aria-modal="true" aria-label="Pase del vehículo"
                        className="sheet-in fixed z-[48] bg-app flex flex-col overflow-hidden shadow-2xl
                            inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl
                            sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[26rem] lg:w-[28rem] sm:rounded-t-none sm:rounded-l-3xl">
                        <div className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-line-soft bg-surface">
                            <button onClick={cerrarPase} aria-label="Cerrar panel"
                                className="w-10 h-10 rounded-xl flex items-center justify-center text-ink-2 hover:bg-surface-3 active:scale-[0.95] transition-all">
                                <X size={19} />
                            </button>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink leading-none">Vehículo registrado</p>
                                <p className="mt-1.5 text-sm font-black text-ink truncate">{labelApto(selV.torre, selV.numero)}</p>
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                            <div className="acc-rise p-4 space-y-3" key={selV.id}>
                                {/* Placa */}
                                <div className="relative overflow-hidden rounded-2xl border border-line bg-surface px-4 py-6 flex flex-col items-center gap-4 text-center">
                                    <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand to-brand-2" />
                                    <PlacaVeh placa={selV.placa} tipo={selV.tipo_vehiculo} grande />
                                    <ChipRelacion relacion={selV.relacion} />
                                </div>

                                {/* QR */}
                                <div className="rounded-2xl border border-line bg-surface p-4 flex flex-col items-center gap-3">
                                    <div id={`qr-veh-${selV.id}`} className="p-2.5 bg-white rounded-2xl border border-line-soft shadow-sm">
                                        {selQr ? <QRImage codigo={selQr.codigo} size={200} /> : (
                                            <div className="w-[200px] h-[200px] rounded-lg bg-surface-2 flex items-center justify-center">
                                                <QrCode size={32} className="text-faint" />
                                            </div>
                                        )}
                                    </div>
                                    <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-ink"><ScanLine size={13} /> Escanea para registrar entrada o salida</p>
                                    {selQr && (
                                        <button onClick={() => descargarQR(selV)}
                                            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 hover:text-ember transition-colors">
                                            <Download size={15} /> Descargar QR
                                        </button>
                                    )}
                                </div>

                                {/* Datos */}
                                <div className="grid grid-cols-2 gap-2">
                                    <Dato icon={Tag} label="Marca">{selDesc?.marca || '—'}</Dato>
                                    <Dato icon={Droplet} label="Color">
                                        <span className="flex items-center gap-1.5 capitalize">
                                            {selDesc?.hex && <span aria-hidden className="inline-block w-3 h-3 rounded-full border border-black/15 shrink-0" style={{ background: selDesc.hex }} />}
                                            {selDesc?.color || '—'}
                                        </span>
                                    </Dato>
                                    <Dato icon={UserRound} label="Propietario del apto" className="col-span-2">
                                        {selTitular?.titular_nombre || <span className="text-fainter font-semibold">Sin propietario registrado</span>}
                                    </Dato>
                                    {selTitular?.titular_telefono && (
                                        <a href={`tel:${selTitular.titular_telefono}`}
                                            className="col-span-2 flex items-center justify-center gap-2 h-12 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black
                                                shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all">
                                            <Phone size={16} /> Llamar · {selTitular.titular_telefono}
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Acciones fijas abajo */}
                        <div className="shrink-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line-soft bg-surface space-y-2">
                            <button onClick={() => setHistorialDe(selV)}
                                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-header text-white text-sm font-black hover:brightness-110 active:scale-[0.98] transition-all">
                                <History size={16} /> Ver entradas y salidas
                            </button>
                            {isAdmin && (
                                <div className="grid grid-cols-2 gap-2">
                                    <button onClick={() => abrirEditar(selV)}
                                        className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                                        <Pencil size={14} /> Editar
                                    </button>
                                    <button onClick={() => setConfirmEliminar(selV)}
                                        className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-red-100 text-sm font-bold text-red-500 hover:bg-red-50 transition-colors">
                                        <Trash2 size={14} /> Eliminar
                                    </button>
                                </div>
                            )}
                        </div>
                    </aside>
                </>
            )}

            {/* ── MODAL HISTORIAL DE ACCESOS ─────────────────────────── */}
            <HistorialVehiculoModal v={historialDe} onClose={() => setHistorialDe(null)} />

            {/* ── MODAL CRUD VEHÍCULO ─────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent closeTone="light" className="sm:max-w-md rounded-2xl border-line p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 pr-14 border-b border-white/10 bg-header">
                        <DialogTitle className="text-base font-black text-white">{editando ? 'Editar vehículo' : 'Registrar vehículo'}</DialogTitle>
                        {editando
                            ? <p className="text-xs text-white/50 mt-0.5 font-mono">{labelApto(editando.torre, editando.numero)} · {editando.placa}</p>
                            : <p className="text-xs text-white/50 mt-0.5">Su código QR se genera automáticamente al guardar</p>}
                    </DialogHeader>
                    <form onSubmit={handleGuardar} className="px-5 py-5 space-y-4">
                        <div>
                            <label className={labelClass}>Tipo de vehículo <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'carro', label: 'Carro', icon: <Car size={20} />, active: 'border-brand bg-gradient-to-br from-brand to-brand-2 text-brand-ink' },
                                    { value: 'moto', label: 'Moto', icon: <Bike size={20} />, active: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white' },
                                    { value: 'bicicleta', label: 'Bici', icon: <Bike size={18} strokeWidth={2.4} />, active: 'border-violet-500 bg-gradient-to-br from-violet-500 to-violet-600 text-white' },
                                ].map(({ value, label, icon, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, tipo_vehiculo: value }))}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all
                                            ${form.tipo_vehiculo === value ? active : 'border-line text-faint hover:border-tint-amber-line'}`}>
                                        {icon}{label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Placa <span className="text-red-400">*</span></label>
                            <input value={form.placa} onChange={e => setForm(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                placeholder="ABC-123" required className={`${inputClass} uppercase font-black tracking-widest text-lg text-center`} />
                        </div>
                        <div>
                            <label className={labelClass}>Apartamento <span className="text-red-400">*</span></label>
                            <div className="flex gap-2">
                                <input value={busquedaAptoForm}
                                    onChange={e => { setBusquedaAptoForm(e.target.value); setAptoError(''); setForm(f => ({ ...f, torre: '', numero: '' })) }}
                                    onBlur={resolverApto} placeholder="5101 ó 5-101" className={`${inputClass} flex-1`} required />
                                {form.torre && form.numero && (
                                    <div className="flex items-center px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 shrink-0">
                                        <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 font-mono">T{form.torre}·{form.numero}</span>
                                    </div>
                                )}
                            </div>
                            {aptoError ? <p className="text-xs text-red-500 mt-1">{aptoError}</p>
                                : <p className="text-xs text-muted-ink mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>}
                        </div>
                        <div>
                            <label className={labelClass}>Relación con el apto <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { value: 'propietario', label: 'Propietario', active: 'border-brand bg-gradient-to-br from-brand to-brand-2 text-brand-ink' },
                                    { value: 'arrendatario', label: 'Arrendatario', active: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white' },
                                ].map(({ value, label, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, relacion: value }))}
                                        className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all
                                            ${form.relacion === value ? active : 'border-line text-muted-ink hover:border-tint-amber-line'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Descripción <span className="text-fainter font-normal normal-case tracking-normal">(opcional)</span></label>
                            <input value={form.descripcion || ''} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                                placeholder="Color, marca, modelo…" className={inputClass} />
                        </div>
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setModalOpen(false)}
                                className="flex-1 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">Cancelar</button>
                            <button type="submit" disabled={guardando}
                                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 active:scale-[0.97] transition-all disabled:opacity-50 disabled:shadow-none">
                                {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ── MODAL CONFIRMAR ELIMINAR ────────────────────────────── */}
            <Dialog open={!!confirmEliminar} onOpenChange={() => setConfirmEliminar(null)}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-line p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <div className="px-6 py-6 text-center">
                        <div className="w-12 h-12 rounded-lg bg-red-50 flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle size={22} className="text-red-500" />
                        </div>
                        <h3 className="font-bold text-ink mb-1">¿Eliminar vehículo?</h3>
                        <p className="text-sm text-ink-2 mb-1 font-mono font-bold">{confirmEliminar?.placa}</p>
                        <p className="text-xs text-muted-ink mb-6">{confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · su código QR también se eliminará</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">Cancelar</button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 active:scale-[0.97] transition-all">Eliminar</button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}