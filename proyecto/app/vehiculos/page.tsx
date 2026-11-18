'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarVehiculo, eliminarVehiculo, getVehiculos, getApartamentosTitulares, getHistorialVehiculo, type VehiculoPayload } from './actions'
import { fmtHoraCol, fmtFechaTextoCol, hoyCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2, Eye, X, AlertTriangle,
    QrCode, Download, UserRound, SlidersHorizontal, ChevronDown, Building,
    ShieldCheck, Settings, Droplet, Tag, ScanLine,
    History, LogIn, LogOut, CalendarDays, Clock, Camera, Keyboard, Inbox,
} from 'lucide-react'
import QRCode from 'qrcode'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8', '1']
// La torre 1 solo tiene los apartamentos 101 a 105
const APTOS_TORRE_1 = ['101', '102', '103', '104', '105']

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-[#e8e3f2]
  focus:outline-none focus:ring-2 focus:ring-[#ffb020]/25 focus:border-[#ffb020]
  bg-white placeholder:text-[#b3aac8] text-[#1c1630] transition-all`
const labelClass = 'block text-xs font-bold text-[#8a80a6] uppercase tracking-widest mb-1.5'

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
    carro: { chip: 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] text-[#2a1600]', accent: 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f]', label: 'Carro', soft: 'bg-[#fff3df]', text: 'text-[#c2600a]' },
    moto: { chip: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white', accent: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600', label: 'Moto', soft: 'bg-fuchsia-50', text: 'text-fuchsia-600' },
    bicicleta: { chip: 'bg-gradient-to-br from-violet-500 to-violet-600 text-white', accent: 'bg-gradient-to-br from-violet-500 to-violet-600', label: 'Bicicleta', soft: 'bg-violet-50', text: 'text-violet-600' },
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

// ── Imágenes del vehículo (PNG/WebP con fondo transparente) ─────
// Van en /public/vehiculos/. Si no existen, se muestra la silueta del ícono.
const IMG_VEHICULO: Record<string, string> = {
    carro: '/vehiculos/carro.png',
    moto: '/vehiculos/moto.png',
    bicicleta: '/vehiculos/bicicleta.png',
}

// ── Estilos de la tarjeta por tipo: azul = carro, violeta = moto, ámbar = bici ──
// (clases completas, no interpoladas, para que Tailwind las detecte)
const CARD_CFG: Record<string, {
    grad: string; iconBox: string
    badgeBg: string; badgeText: string; badgeIcon: string
    avatarBg: string; avatarIcon: string
    stripBg: string; stripDivide: string; stripIcon: string
}> = {
    carro: {
        grad: 'linear-gradient(120deg,#d97706 0%,#7c2d12 55%,#1c1630 100%)', iconBox: 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f]',
        badgeBg: 'bg-[#fff3df]', badgeText: 'text-[#a35400]', badgeIcon: 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f]',
        avatarBg: 'bg-[#fff3df]', avatarIcon: 'text-[#c2600a]',
        stripBg: 'bg-[#fff8ec]', stripDivide: 'divide-[#ffe4b3]', stripIcon: 'bg-[#ffe4b3] text-[#a35400]',
    },
    moto: {
        grad: 'linear-gradient(120deg,#c026d3 0%,#701a75 55%,#1c1630 100%)', iconBox: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600',
        badgeBg: 'bg-fuchsia-50', badgeText: 'text-fuchsia-700', badgeIcon: 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600',
        avatarBg: 'bg-fuchsia-50', avatarIcon: 'text-fuchsia-500',
        stripBg: 'bg-fuchsia-50/70', stripDivide: 'divide-fuchsia-100', stripIcon: 'bg-fuchsia-100 text-fuchsia-600',
    },
    bicicleta: {
        grad: 'linear-gradient(120deg,#7c3aed 0%,#4c1d95 55%,#1c1630 100%)', iconBox: 'bg-gradient-to-br from-violet-500 to-violet-600',
        badgeBg: 'bg-violet-50', badgeText: 'text-violet-700', badgeIcon: 'bg-gradient-to-br from-violet-500 to-violet-600',
        avatarBg: 'bg-violet-50', avatarIcon: 'text-violet-500',
        stripBg: 'bg-violet-50/70', stripDivide: 'divide-violet-100', stripIcon: 'bg-violet-100 text-violet-600',
    },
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
            <DialogContent closeTone="light" className="sm:max-w-lg rounded-2xl border-[#e8e3f2] p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[90dvh] flex flex-col gap-0">
                <DialogHeader className="px-5 pt-5 pb-4 pr-14 bg-[#161027] shrink-0">
                    <DialogTitle className="text-base font-black text-white flex items-center gap-2">
                        <History size={16} className="text-[#ffb020]" /> Historial de accesos
                    </DialogTitle>
                    {v && (
                        <p className="text-xs text-white/60 mt-0.5">
                            <span className="font-mono font-bold text-white/90">{v.placa}</span> · {labelApto(v.torre, v.numero)}
                            {!cargando && !error && <> · {entradas} entrada{entradas !== 1 ? 's' : ''} · {salidas} salida{salidas !== 1 ? 's' : ''}</>}
                        </p>
                    )}
                </DialogHeader>

                <div className="flex-1 overflow-y-auto bg-[#f4f1f9] p-3 sm:p-4 space-y-2.5 min-h-[200px]">
                    {cargando ? (
                        <div className="flex items-center justify-center py-14">
                            <div className="w-8 h-8 rounded-full border-2 border-[#e8e3f2] border-t-[#ff7a2f] animate-spin" />
                        </div>
                    ) : error ? (
                        <p className="text-sm text-red-600 text-center py-10">{error}</p>
                    ) : dias.length === 0 ? (
                        <div className="flex flex-col items-center py-12 gap-2 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-white border border-[#eee9f6] flex items-center justify-center">
                                <Inbox size={24} strokeWidth={1.5} className="text-[#d3cbe6]" />
                            </div>
                            <p className="text-sm font-bold text-[#8a80a6]">Sin entradas ni salidas registradas</p>
                            <p className="text-xs text-[#b3aac8] px-6">Aparecerán aquí cuando se escanee el QR de este vehículo.</p>
                        </div>
                    ) : dias.map(({ dia, items }, i) => {
                        const abierto = cerrados[dia] === undefined ? (i === 0 || dia === hoy) : !cerrados[dia]
                        const esHoy = dia === hoy
                        const ent = items.filter(a => a.tipo_acceso === 'entrada').length
                        return (
                            <div key={dia} className={`rounded-2xl border overflow-hidden bg-white ${esHoy ? 'border-[#161027]/25 shadow-sm' : 'border-[#eee9f6]'}`}>
                                <button type="button" onClick={() => setCerrados(c => ({ ...c, [dia]: abierto }))}
                                    className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors ${esHoy ? 'bg-[#161027]' : 'hover:bg-[#faf8fd]'}`}>
                                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${esHoy ? 'bg-white/15' : 'bg-[#f4f1f9]'}`}>
                                        <CalendarDays size={15} className={esHoy ? 'text-white' : 'text-[#8a80a6]'} />
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className={`block text-sm font-bold capitalize truncate ${esHoy ? 'text-white' : 'text-[#1c1630]'}`}>
                                            {fmtFechaTextoCol(dia, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                            {esHoy && <span className="ml-2 align-middle px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold uppercase tracking-wider">Hoy</span>}
                                        </span>
                                        <span className={`block text-[11px] mt-0.5 ${esHoy ? 'text-white/55' : 'text-[#8a80a6]'}`}>
                                            {ent} entrada{ent !== 1 ? 's' : ''} · {items.length - ent} salida{items.length - ent !== 1 ? 's' : ''}
                                        </span>
                                    </span>
                                    <ChevronDown size={16} className={`shrink-0 transition-transform ${abierto ? 'rotate-180' : ''} ${esHoy ? 'text-white/60' : 'text-[#b3aac8]'}`} />
                                </button>

                                {abierto && (
                                    <ul className="divide-y divide-[#f1edf8] border-t border-[#eee9f6]">
                                        {items.map(a => {
                                            const entrada = a.tipo_acceso === 'entrada'
                                            return (
                                                <li key={a.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                                    <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${entrada ? 'bg-emerald-50 text-emerald-600' : 'bg-[#f4f1f9] text-[#6a5a96]'}`}>
                                                        {entrada ? <LogIn size={16} strokeWidth={2.4} /> : <LogOut size={16} strokeWidth={2.4} />}
                                                    </span>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-black text-[#1c1630] uppercase tracking-wide">{entrada ? 'Entrada' : 'Salida'}</p>
                                                        <p className="text-[11px] text-[#8a80a6] truncate flex items-center gap-1">
                                                            <ShieldCheck size={11} className="shrink-0" />
                                                            <span className="truncate uppercase">{a.vigilante_nombre}</span>
                                                        </p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <p className="text-sm font-bold text-[#1c1630] tabular-nums flex items-center gap-1 justify-end">
                                                            <Clock size={12} className="text-[#b3aac8]" />{fmtHoraCol(a.fecha_acceso)}
                                                        </p>
                                                        <p className="text-[10px] font-semibold text-[#b3aac8] flex items-center gap-1 justify-end">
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

// ── Tarjeta de vehículo ─────────────────────────────────────────
function VehiculoCard({ v, titular, isAdmin, onEdit, onDelete, onHistorial }: {
    v: Vehiculo; titular?: Titular; isAdmin: boolean
    onEdit: (v: Vehiculo) => void
    onDelete: (v: Vehiculo) => void
    onHistorial: (v: Vehiculo) => void
}) {
    const tipo = CARD_CFG[v.tipo_vehiculo] ? v.tipo_vehiculo : 'carro'
    const cfg = TIPO_CFG[tipo]
    const c = CARD_CFG[tipo]
    const qr = v.codigos_qr?.[0]
    const [imgFalla, setImgFalla] = useState(false)
    const { marca, color, hex } = parsearDescripcion(v.descripcion)
    const esPropietario = v.relacion === 'propietario'

    const descargar = () => {
        const cv = document.getElementById(`qr-veh-${v.id}`)?.querySelector('canvas') as HTMLCanvasElement
        if (cv) { const a = document.createElement('a'); a.download = `qr-${v.placa}.png`; a.href = cv.toDataURL(); a.click() }
    }

    const datos = [
        { icon: <TipoIcon tipo={v.tipo_vehiculo} size={13} />, label: 'Placa', value: v.placa, dot: undefined as string | undefined },
        { icon: <Tag size={13} />, label: 'Marca', value: marca || '—', dot: undefined },
        { icon: <Droplet size={13} />, label: 'Color', value: color || '—', dot: hex },
    ]

    return (
        <div className="group relative bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_1px_2px_rgba(28,22,48,0.04)] hover:shadow-[0_20px_40px_-24px_rgba(28,22,48,0.45)] transition-all duration-200 overflow-hidden">
            {/* ── Encabezado con degradado ── */}
            <div className="relative overflow-hidden px-4 pt-4 pb-9" style={{ background: c.grad }}>
                <div className="pointer-events-none absolute -right-16 -bottom-24 w-64 h-64 rounded-full bg-white/10" />
                <div className="pointer-events-none absolute -right-4 -top-20 w-52 h-52 rounded-full bg-white/5" />

                <div className="relative flex items-center gap-2 mb-3">
                    <span className="h-px w-5 bg-white/40" />
                    <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-white/60">Vehículo registrado</span>
                </div>

                <div className="relative flex items-center gap-3 pr-[38%]">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-lg ${c.iconBox}`}>
                        <TipoIcon tipo={v.tipo_vehiculo} size={22} className="text-white" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[1.4rem] font-black tracking-wide text-white leading-none truncate">{v.placa}</p>
                        <p className="text-xs font-semibold tracking-widest uppercase text-white/60 mt-1.5">{cfg.label}</p>
                    </div>
                </div>

                {/* Imagen del vehículo (o silueta de respaldo) */}
                {imgFalla ? (
                    <TipoIcon tipo={v.tipo_vehiculo} size={96} className="pointer-events-none absolute right-3 bottom-6 !text-white/15" />
                ) : (
                    <div className="pointer-events-none absolute right-2 bottom-6 w-[38%] h-[6rem] flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={IMG_VEHICULO[tipo]}
                            alt=""
                            draggable={false}
                            onError={() => setImgFalla(true)}
                            className="max-w-full max-h-full object-contain drop-shadow-[0_10px_12px_rgba(0,0,0,0.45)]"
                        />
                    </div>
                )}
            </div>

            {/* ── Cuerpo: propietario + QR + datos ── */}
            <div className="relative -mt-5 rounded-t-3xl bg-white p-4 space-y-3.5">
                <div className="flex gap-3">
                    <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                            <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${c.avatarBg}`}>
                                <UserRound size={19} className={c.avatarIcon} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[15px] font-black uppercase text-[#1c1630] leading-tight break-words">
                                    {titular?.titular_nombre || <span className="text-[#c3bbd9] font-normal normal-case">Sin propietario registrado</span>}
                                </p>
                                {v.descripcion && (
                                    <p className="text-xs font-semibold uppercase tracking-wide text-[#8a80a6] truncate mt-0.5">{v.descripcion}</p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-md text-xs font-bold capitalize ${c.badgeBg} ${c.badgeText}`}>
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center ${c.badgeIcon}`}>
                                    {esPropietario ? <ShieldCheck size={11} className="text-white" /> : <Settings size={11} className="text-white" />}
                                </span>
                                {v.relacion}
                            </span>
                            <span className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-bold bg-[#f4f1f9] text-[#5b4a8a]">
                                T{v.torre} · {v.numero}
                            </span>
                        </div>
                    </div>

                    {/* QR — visible de una vez */}
                    <div className="shrink-0 flex flex-col items-center gap-1.5">
                        <div id={`qr-veh-${v.id}`} className="relative p-2 bg-white border border-[#eee9f6] rounded-2xl shadow-sm">
                            {qr ? <QRImage codigo={qr.codigo} size={88} /> : (
                                <div className="w-[88px] h-[88px] rounded-lg bg-[#faf8fd] flex items-center justify-center">
                                    <QrCode size={20} className="text-[#d3cbe6]" />
                                </div>
                            )}
                            {qr && (
                                <button onClick={descargar} title="Descargar QR"
                                    className="absolute -top-2 -right-2 w-6 h-6 rounded-md bg-white border border-[#e8e3f2] shadow flex items-center justify-center text-[#5b4a8a] hover:text-[#e8790f] transition-colors">
                                    <Download size={11} />
                                </button>
                            )}
                        </div>
                        <p className="flex items-center gap-1 text-[10px] font-semibold text-[#8a80a6]">
                            <ScanLine size={11} /> Escanea aquí
                        </p>
                    </div>
                </div>

                {/* Franja de datos: placa, marca, color */}
                <div className={`grid grid-cols-3 divide-x ${c.stripDivide} rounded-2xl ${c.stripBg} py-3`}>
                    {datos.map(d => (
                        <div key={d.label} className="px-2.5 min-w-0">
                            <span className={`w-7 h-7 rounded-lg flex items-center justify-center mb-1.5 ${c.stripIcon}`}>{d.icon}</span>
                            <p className="text-[9px] font-bold tracking-widest uppercase text-[#8a80a6] leading-none mb-1">{d.label}</p>
                            <p className="text-[13px] font-black uppercase text-[#1c1630] truncate leading-tight">
                                {d.dot && (
                                    <span className="inline-block w-2.5 h-2.5 rounded-full border border-black/10 mr-1.5 align-[-1px]" style={{ background: d.dot }} />
                                )}
                                {d.value}
                            </p>
                        </div>
                    ))}
                </div>
            </div>

            <button onClick={() => onHistorial(v)}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 border-t border-[#eee9f6] text-xs font-bold text-[#5b4a8a] hover:text-[#e8790f] hover:bg-[#faf8fd] transition-colors">
                <History size={13} /> Ver entradas y salidas
            </button>

            {isAdmin && (
                <div className="border-t border-[#eee9f6] grid grid-cols-2">
                    <button onClick={() => onEdit(v)}
                        className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-[#5b4a8a] hover:text-[#e8790f] hover:bg-[#faf8fd] transition-colors border-r border-[#eee9f6]">
                        <Pencil size={12} /> Editar
                    </button>
                    <button onClick={() => onDelete(v)}
                        className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-[#5b4a8a] hover:text-red-600 hover:bg-red-50 transition-colors">
                        <Trash2 size={12} /> Eliminar
                    </button>
                </div>
            )}
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ════════════════════════════════════════════════════════════════
export default function VehiculosPage() {
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilListo, setPerfilListo] = useState(false)
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([])
    const [titulares, setTitulares] = useState<Titular[]>([])
    const [cargando, setCargando] = useState(true)

    // Búsqueda unificada + filtros
    const [busqueda, setBusqueda] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<'todos' | 'carro' | 'moto' | 'bicicleta'>('todos')
    const [filtroRelacion, setFiltroRelacion] = useState<'todos' | 'propietario' | 'arrendatario'>('todos')
    const [masFiltros, setMasFiltros] = useState(false)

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
    }, [vehiculos, busqueda, filtroTipo, filtroRelacion, titularDe])

    // Agrupar por torre para las secciones
    const gruposPorTorre = useMemo(() => {
        const grupos: Record<string, Vehiculo[]> = {}
        for (const v of vehiculosFiltrados) {
            if (!grupos[v.torre]) grupos[v.torre] = []
            grupos[v.torre].push(v)
        }
        return TORRES.filter(t => grupos[t]?.length).map(t => ({ torre: t, items: grupos[t] }))
    }, [vehiculosFiltrados])

    const hayFiltros = busqueda || filtroTipo !== 'todos' || filtroRelacion !== 'todos'
    const limpiarFiltros = () => { setBusqueda(''); setFiltroTipo('todos'); setFiltroRelacion('todos') }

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
        try { await eliminarVehiculo(confirmEliminar.id); setConfirmEliminar(null); cargarVehiculos() }
        catch (err: any) { alert(err.message) }
    }

    const resumen = {
        total: vehiculos.length,
        carros: vehiculos.filter(v => v.tipo_vehiculo === 'carro').length,
        motos: vehiculos.filter(v => v.tipo_vehiculo === 'moto').length,
        bicis: vehiculos.filter(v => v.tipo_vehiculo === 'bicicleta').length,
    }

    return (
        <div className="min-h-dvh bg-[#f4f1f9]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Vehículos" />

                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-5 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                                <Car size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                            </span>
                            <div className="min-w-0">
                                <h1 className="text-xl sm:text-2xl font-black text-[#1c1630] tracking-tight">Vehículos</h1>
                                <p className="text-sm text-[#8a80a6] mt-0.5">
                                    {isAdmin ? 'Cada vehículo genera su código QR automáticamente' : 'Consulta los vehículos registrados'}
                                </p>
                            </div>
                        </div>
                        {perfilListo && !isAdmin && (
                            <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f1f9] border border-[#e8e3f2] text-xs font-bold text-[#5b4a8a] shrink-0">
                                <Eye size={12} /> Solo lectura
                            </span>
                        )}
                    </div>

                    {/* ── STATS ──────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                        {[
                            { label: 'Total', value: resumen.total, icon: <SlidersHorizontal size={11} />, iconBg: 'bg-[#f4f1f9]', iconText: 'text-[#8a80a6]' },
                            { label: 'Carros', value: resumen.carros, icon: <Car size={11} />, iconBg: 'bg-[#fff3df]', iconText: 'text-[#c2600a]' },
                            { label: 'Motos', value: resumen.motos, icon: <Bike size={11} />, iconBg: 'bg-fuchsia-50', iconText: 'text-fuchsia-500' },
                            { label: 'Bicicletas', value: resumen.bicis, icon: <Bike size={11} strokeWidth={2.4} />, iconBg: 'bg-violet-50', iconText: 'text-violet-500' },
                        ].map(({ label, value, icon, iconBg, iconText }) => (
                            <div key={label} className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3 min-w-0">
                                <div className="flex items-center gap-1.5 mb-1.5">
                                    <div className={`w-6 h-6 rounded-md ${iconBg} flex items-center justify-center shrink-0`}>
                                        <span className={iconText}>{icon}</span>
                                    </div>
                                    <p className="text-[9px] sm:text-[10px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">{label}</p>
                                </div>
                                <p className="text-xl sm:text-2xl font-black text-[#1c1630] leading-none tabular-nums">{value}</p>
                            </div>
                        ))}
                    </div>

                    {/* ── BÚSQUEDA UNIFICADA ──────────────────────────────── */}
                    <div className="bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-3 sm:p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row gap-2.5">
                            <div className="relative flex-1">
                                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3aac8]" />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar por apto (5-101), placa o propietario…"
                                    className="w-full pl-10 pr-9 py-3 text-sm rounded-xl border border-[#e8e3f2] focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 bg-white text-[#1c1630] placeholder:text-[#b3aac8] transition-all"
                                />
                                {busqueda && (
                                    <button onClick={() => setBusqueda('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#b3aac8] hover:text-[#1c1630]">
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black hover:brightness-105 active:scale-[0.97] transition-all shadow-[0_10px_20px_-10px_rgba(255,122,47,0.85)] shrink-0">
                                    <Plus size={16} />
                                    <span className="hidden sm:inline">Registrar vehículo</span>
                                    <span className="sm:hidden">Nuevo</span>
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1 bg-[#f4f1f9] rounded-xl p-1">
                                {([
                                    ['todos', 'Todos', null],
                                    ['carro', 'Carros', <Car key="c" size={13} />],
                                    ['moto', 'Motos', <Bike key="m" size={13} />],
                                    ['bicicleta', 'Bicis', <Bike key="b" size={13} strokeWidth={2.4} />],
                                ] as const).map(([val, label, icon]) => (
                                    <button key={val} onClick={() => setFiltroTipo(val)}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                                            ${filtroTipo === val ? 'bg-[#161027] text-white shadow-sm' : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                                        {icon}{label}
                                    </button>
                                ))}
                            </div>
                            <button onClick={() => setMasFiltros(v => !v)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border
                                    ${masFiltros || filtroRelacion !== 'todos' ? 'bg-[#161027] text-white border-[#161027]' : 'border-[#e8e3f2] text-[#5b4a8a] hover:bg-[#faf8fd]'}`}>
                                <SlidersHorizontal size={12} />Relación
                                <ChevronDown size={12} className={`transition-transform ${masFiltros ? 'rotate-180' : ''}`} />
                            </button>
                            {hayFiltros && (
                                <button onClick={limpiarFiltros} className="text-xs text-[#8a80a6] hover:text-red-500 flex items-center gap-1 transition-colors ml-auto">
                                    <X size={12} /> Limpiar
                                </button>
                            )}
                        </div>

                        {masFiltros && (
                            <div className="flex items-center gap-1 bg-[#f4f1f9] rounded-xl p-1 w-fit">
                                {([['todos', 'Todas'], ['propietario', 'Propietario'], ['arrendatario', 'Arrendatario']] as const).map(([val, label]) => (
                                    <button key={val} onClick={() => setFiltroRelacion(val)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                                            ${filtroRelacion === val ? 'bg-white text-[#1c1630] shadow-sm' : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <p className="text-xs font-bold text-[#8a80a6] px-1">
                        {cargando ? <span className="animate-pulse">Cargando…</span>
                            : vehiculosFiltrados.length === 0 ? 'Sin resultados'
                                : `${vehiculosFiltrados.length} vehículo${vehiculosFiltrados.length !== 1 ? 's' : ''} encontrado${vehiculosFiltrados.length !== 1 ? 's' : ''}`}
                    </p>

                    {/* ── LISTA AGRUPADA POR TORRE ────────────────────────── */}
                    {gruposPorTorre.length > 0 && (
                        <div className="space-y-5">
                            {gruposPorTorre.map(({ torre, items }) => (
                                <div key={torre}>
                                    <div className="flex items-center gap-2 mb-2.5 px-1">
                                        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0">
                                            <Building size={12} className="text-[#2a1600]" />
                                        </div>
                                        <h3 className="text-sm font-bold text-[#1c1630]">Torre {torre}</h3>
                                        <span className="text-xs text-[#8a80a6] bg-[#f4f1f9] px-2 py-0.5 rounded-md">{items.length}</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                        {items.map(v => (
                                            <VehiculoCard key={v.id} v={v} titular={titularDe(v.torre, v.numero)}
                                                isAdmin={isAdmin} onEdit={abrirEditar} onDelete={setConfirmEliminar} onHistorial={setHistorialDe} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Estado vacío */}
                    {!cargando && vehiculosFiltrados.length === 0 && (
                        <div className="bg-white rounded-2xl border border-[#e8e3f2] py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-[#faf8fd] border border-[#eee9f6] flex items-center justify-center mb-4">
                                <Car size={32} strokeWidth={1.2} className="text-[#d3cbe6]" />
                            </div>
                            <p className="font-bold text-[#1c1630] mb-1">Sin resultados</p>
                            <p className="text-sm text-[#8a80a6] mb-5">Prueba cambiando la búsqueda o los filtros</p>
                            <button onClick={limpiarFiltros}
                                className="px-4 py-2 rounded-xl border border-[#e8e3f2] text-sm text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors mb-3">
                                Ver todos
                            </button>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black hover:brightness-105 active:scale-[0.97] transition-all shadow-[0_10px_20px_-10px_rgba(255,122,47,0.85)]">
                                    <Plus size={16} /> Registrar vehículo
                                </button>
                            )}
                        </div>
                    )}
                </main>
            </div>

            {/* ── MODAL HISTORIAL DE ACCESOS ─────────────────────────── */}
            <HistorialVehiculoModal v={historialDe} onClose={() => setHistorialDe(null)} />

            {/* ── MODAL CRUD VEHÍCULO ─────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent closeTone="light" className="sm:max-w-md rounded-2xl border-[#e8e3f2] p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 pr-14 border-b border-white/10 bg-[#161027]">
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
                                    { value: 'carro', label: 'Carro', icon: <Car size={20} />, active: 'border-[#ffb020] bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] text-[#2a1600]' },
                                    { value: 'moto', label: 'Moto', icon: <Bike size={20} />, active: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white' },
                                    { value: 'bicicleta', label: 'Bici', icon: <Bike size={18} strokeWidth={2.4} />, active: 'border-violet-500 bg-gradient-to-br from-violet-500 to-violet-600 text-white' },
                                ].map(({ value, label, icon, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, tipo_vehiculo: value }))}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all
                                            ${form.tipo_vehiculo === value ? active : 'border-[#e8e3f2] text-[#b3aac8] hover:border-[#ffcf7a]'}`}>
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
                                        <span className="text-xs font-black text-emerald-700 font-mono">T{form.torre}·{form.numero}</span>
                                    </div>
                                )}
                            </div>
                            {aptoError ? <p className="text-xs text-red-500 mt-1">{aptoError}</p>
                                : <p className="text-xs text-[#8a80a6] mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>}
                        </div>
                        <div>
                            <label className={labelClass}>Relación con el apto <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { value: 'propietario', label: 'Propietario', active: 'border-[#ffb020] bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] text-[#2a1600]' },
                                    { value: 'arrendatario', label: 'Arrendatario', active: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white' },
                                ].map(({ value, label, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, relacion: value }))}
                                        className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all
                                            ${form.relacion === value ? active : 'border-[#e8e3f2] text-[#8a80a6] hover:border-[#ffcf7a]'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Descripción <span className="text-[#c3bbd9] font-normal normal-case tracking-normal">(opcional)</span></label>
                            <input value={form.descripcion || ''} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                                placeholder="Color, marca, modelo…" className={inputClass} />
                        </div>
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setModalOpen(false)}
                                className="flex-1 py-3 rounded-xl border border-[#e8e3f2] text-sm font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">Cancelar</button>
                            <button type="submit" disabled={guardando}
                                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.97] transition-all disabled:opacity-50 disabled:shadow-none">
                                {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ── MODAL CONFIRMAR ELIMINAR ────────────────────────────── */}
            <Dialog open={!!confirmEliminar} onOpenChange={() => setConfirmEliminar(null)}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-[#e8e3f2] p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <div className="px-6 py-6 text-center">
                        <div className="w-12 h-12 rounded-lg bg-red-50 flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle size={22} className="text-red-500" />
                        </div>
                        <h3 className="font-bold text-[#1c1630] mb-1">¿Eliminar vehículo?</h3>
                        <p className="text-sm text-[#5b4a8a] mb-1 font-mono font-bold">{confirmEliminar?.placa}</p>
                        <p className="text-xs text-[#8a80a6] mb-6">{confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · su código QR también se eliminará</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-[#e8e3f2] text-sm font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">Cancelar</button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 active:scale-[0.97] transition-all">Eliminar</button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}