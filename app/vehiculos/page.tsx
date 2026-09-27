'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarVehiculo, eliminarVehiculo, getVehiculos, getApartamentosTitulares, type VehiculoPayload } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2, Eye, X, AlertTriangle,
    QrCode, Download, UserRound, SlidersHorizontal, ChevronDown, Building,
} from 'lucide-react'
import QRCode from 'qrcode'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8']

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:ring-2 focus:ring-gray-100 focus:border-gray-400
  bg-white placeholder:text-gray-300 text-gray-900 transition-all`
const labelClass = 'block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5'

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
    carro: { chip: 'bg-blue-500 text-white', accent: 'bg-blue-500', label: 'Carro', soft: 'bg-blue-50', text: 'text-blue-600' },
    moto: { chip: 'bg-violet-500 text-white', accent: 'bg-violet-500', label: 'Moto', soft: 'bg-violet-50', text: 'text-violet-600' },
    bicicleta: { chip: 'bg-amber-500 text-white', accent: 'bg-amber-500', label: 'Bicicleta', soft: 'bg-amber-50', text: 'text-amber-600' },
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

// ── Tarjeta de vehículo — profesional, con QR siempre visible ──
function VehiculoCard({ v, titular, isAdmin, onEdit, onDelete }: {
    v: Vehiculo; titular?: Titular; isAdmin: boolean
    onEdit: (v: Vehiculo) => void
    onDelete: (v: Vehiculo) => void
}) {
    const cfg = TIPO_CFG[v.tipo_vehiculo] || TIPO_CFG.carro
    const qr = v.codigos_qr?.[0]

    const descargar = () => {
        const c = document.getElementById(`qr-veh-${v.id}`)?.querySelector('canvas') as HTMLCanvasElement
        if (c) { const a = document.createElement('a'); a.download = `qr-${v.placa}.png`; a.href = c.toDataURL(); a.click() }
    }

    return (
        <div className="group relative bg-white rounded-2xl border border-gray-100 hover:border-gray-300 hover:shadow-md transition-all duration-200 overflow-hidden">
            <div className={`h-[3px] w-full ${cfg.accent}`} />
            <div className="p-4 flex gap-3">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 mb-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cfg.chip}`}>
                            <TipoIcon tipo={v.tipo_vehiculo} size={18} className="text-white" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-lg font-black tracking-wider text-gray-900 font-mono leading-none truncate">{v.placa}</p>
                            <p className="text-[11px] text-gray-400 font-semibold mt-1 uppercase tracking-wide">{cfg.label}</p>
                        </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600 mb-2">
                        T{v.torre}·{v.numero}
                    </span>

                    <div className="flex items-center gap-2 mb-1">
                        <UserRound size={13} className="text-gray-300 shrink-0" />
                        <p className="text-sm font-semibold text-gray-700 truncate">
                            {titular?.titular_nombre || <span className="text-gray-300 font-normal">Sin propietario registrado</span>}
                        </p>
                    </div>
                    {v.descripcion && <p className="text-xs text-gray-400 ml-[21px] truncate mb-1">{v.descripcion}</p>}

                    <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize mt-1.5
                        ${v.relacion === 'propietario' ? 'bg-blue-50 text-blue-600' : 'bg-violet-50 text-violet-600'}`}>
                        {v.relacion}
                    </span>
                </div>

                {/* QR — visible de una vez, sin botón */}
                <div className="shrink-0 flex flex-col items-center gap-1.5">
                    <div id={`qr-veh-${v.id}`} className="p-1.5 bg-white border border-gray-100 rounded-xl">
                        {qr ? <QRImage codigo={qr.codigo} size={84} /> : (
                            <div className="w-[84px] h-[84px] rounded-lg bg-gray-50 flex items-center justify-center">
                                <QrCode size={20} className="text-gray-200" />
                            </div>
                        )}
                    </div>
                    {qr && (
                        <button onClick={descargar} title="Descargar QR" className="text-[10px] font-semibold text-gray-400 hover:text-gray-700 flex items-center gap-1 transition-colors">
                            <Download size={10} /> QR
                        </button>
                    )}
                </div>
            </div>

            {isAdmin && (
                <div className="border-t border-gray-100 grid grid-cols-2">
                    <button onClick={() => onEdit(v)}
                        className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors border-r border-gray-100">
                        <Pencil size={12} /> Editar
                    </button>
                    <button onClick={() => onDelete(v)}
                        className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors">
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
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Vehículos" />

                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-5 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Vehículos</h1>
                            <p className="text-sm text-gray-400 mt-0.5">
                                {isAdmin ? 'Cada vehículo genera su código QR automáticamente' : 'Consulta los vehículos registrados'}
                            </p>
                        </div>
                        {perfilListo && !isAdmin && (
                            <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold text-gray-500 shrink-0">
                                <Eye size={12} /> Solo lectura
                            </span>
                        )}
                    </div>

                    {/* ── STATS ──────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                        {[
                            { label: 'Total', value: resumen.total, icon: <SlidersHorizontal size={11} />, iconBg: 'bg-gray-100', iconText: 'text-gray-400' },
                            { label: 'Carros', value: resumen.carros, icon: <Car size={11} />, iconBg: 'bg-blue-50', iconText: 'text-blue-500' },
                            { label: 'Motos', value: resumen.motos, icon: <Bike size={11} />, iconBg: 'bg-violet-50', iconText: 'text-violet-500' },
                            { label: 'Bicicletas', value: resumen.bicis, icon: <Bike size={11} strokeWidth={2.4} />, iconBg: 'bg-amber-50', iconText: 'text-amber-500' },
                        ].map(({ label, value, icon, iconBg, iconText }) => (
                            <div key={label} className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3 min-w-0">
                                <div className="flex items-center gap-1.5 mb-1.5">
                                    <div className={`w-6 h-6 rounded-md ${iconBg} flex items-center justify-center shrink-0`}>
                                        <span className={iconText}>{icon}</span>
                                    </div>
                                    <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">{label}</p>
                                </div>
                                <p className="text-xl sm:text-2xl font-black text-gray-900 leading-none">{value}</p>
                            </div>
                        ))}
                    </div>

                    {/* ── BÚSQUEDA UNIFICADA ──────────────────────────────── */}
                    <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row gap-2.5">
                            <div className="relative flex-1">
                                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar por apto (5-101), placa o propietario…"
                                    className="w-full pl-10 pr-9 py-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 placeholder:text-gray-300 transition-colors"
                                />
                                {busqueda && (
                                    <button onClick={() => setBusqueda('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all shadow-sm shrink-0">
                                    <Plus size={16} />
                                    <span className="hidden sm:inline">Registrar vehículo</span>
                                    <span className="sm:hidden">Nuevo</span>
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1">
                                {([
                                    ['todos', 'Todos', null],
                                    ['carro', 'Carros', <Car key="c" size={13} />],
                                    ['moto', 'Motos', <Bike key="m" size={13} />],
                                    ['bicicleta', 'Bicis', <Bike key="b" size={13} strokeWidth={2.4} />],
                                ] as const).map(([val, label, icon]) => (
                                    <button key={val} onClick={() => setFiltroTipo(val)}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                                            ${filtroTipo === val ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-700'}`}>
                                        {icon}{label}
                                    </button>
                                ))}
                            </div>
                            <button onClick={() => setMasFiltros(v => !v)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border
                                    ${masFiltros || filtroRelacion !== 'todos' ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                                <SlidersHorizontal size={12} />Relación
                                <ChevronDown size={12} className={`transition-transform ${masFiltros ? 'rotate-180' : ''}`} />
                            </button>
                            {hayFiltros && (
                                <button onClick={limpiarFiltros} className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1 transition-colors ml-auto">
                                    <X size={12} /> Limpiar
                                </button>
                            )}
                        </div>

                        {masFiltros && (
                            <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1 w-fit">
                                {([['todos', 'Todas'], ['propietario', 'Propietario'], ['arrendatario', 'Arrendatario']] as const).map(([val, label]) => (
                                    <button key={val} onClick={() => setFiltroRelacion(val)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                            ${filtroRelacion === val ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-700'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <p className="text-xs font-semibold text-gray-400 px-1">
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
                                        <div className="w-6 h-6 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
                                            <Building size={12} className="text-white" />
                                        </div>
                                        <h3 className="text-sm font-bold text-gray-700">Torre {torre}</h3>
                                        <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{items.length}</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                        {items.map(v => (
                                            <VehiculoCard key={v.id} v={v} titular={titularDe(v.torre, v.numero)}
                                                isAdmin={isAdmin} onEdit={abrirEditar} onDelete={setConfirmEliminar} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Estado vacío */}
                    {!cargando && vehiculosFiltrados.length === 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-4">
                                <Car size={32} strokeWidth={1.2} className="text-gray-300" />
                            </div>
                            <p className="font-bold text-gray-600 mb-1">Sin resultados</p>
                            <p className="text-sm text-gray-400 mb-5">Prueba cambiando la búsqueda o los filtros</p>
                            <button onClick={limpiarFiltros}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors mb-3">
                                Ver todos
                            </button>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all">
                                    <Plus size={16} /> Registrar vehículo
                                </button>
                            )}
                        </div>
                    )}
                </main>
            </div>

            {/* ── MODAL CRUD VEHÍCULO ─────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-bold">{editando ? 'Editar vehículo' : 'Registrar vehículo'}</DialogTitle>
                        {editando
                            ? <p className="text-xs text-gray-400 mt-0.5 font-mono">{labelApto(editando.torre, editando.numero)} · {editando.placa}</p>
                            : <p className="text-xs text-gray-400 mt-0.5">Su código QR se genera automáticamente al guardar</p>}
                    </DialogHeader>
                    <form onSubmit={handleGuardar} className="px-5 py-5 space-y-4">
                        <div>
                            <label className={labelClass}>Tipo de vehículo <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'carro', label: 'Carro', icon: <Car size={20} />, active: 'border-blue-500 bg-blue-500 text-white' },
                                    { value: 'moto', label: 'Moto', icon: <Bike size={20} />, active: 'border-violet-500 bg-violet-500 text-white' },
                                    { value: 'bicicleta', label: 'Bici', icon: <Bike size={18} strokeWidth={2.4} />, active: 'border-amber-500 bg-amber-500 text-white' },
                                ].map(({ value, label, icon, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, tipo_vehiculo: value }))}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all
                                            ${form.tipo_vehiculo === value ? active : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}>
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
                                : <p className="text-xs text-gray-400 mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>}
                        </div>
                        <div>
                            <label className={labelClass}>Relación con el apto <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { value: 'propietario', label: 'Propietario', active: 'border-blue-500 bg-blue-500 text-white' },
                                    { value: 'arrendatario', label: 'Arrendatario', active: 'border-violet-500 bg-violet-500 text-white' },
                                ].map(({ value, label, active }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, relacion: value }))}
                                        className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all
                                            ${form.relacion === value ? active : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Descripción <span className="text-gray-300 font-normal normal-case tracking-normal">(opcional)</span></label>
                            <input value={form.descripcion || ''} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                                placeholder="Color, marca, modelo…" className={inputClass} />
                        </div>
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setModalOpen(false)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
                            <button type="submit" disabled={guardando}
                                className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all disabled:opacity-50">
                                {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ── MODAL CONFIRMAR ELIMINAR ────────────────────────────── */}
            <Dialog open={!!confirmEliminar} onOpenChange={() => setConfirmEliminar(null)}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <div className="px-6 py-6 text-center">
                        <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle size={22} className="text-red-500" />
                        </div>
                        <h3 className="font-bold text-gray-900 mb-1">¿Eliminar vehículo?</h3>
                        <p className="text-sm text-gray-500 mb-1 font-mono font-bold">{confirmEliminar?.placa}</p>
                        <p className="text-xs text-gray-400 mb-6">{confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · su código QR también se eliminará</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 active:scale-[0.97] transition-all">Eliminar</button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}