'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import {
    guardarVehiculo, eliminarVehiculo, getVehiculos, getApartamentosTitulares,
    getVigilantesQR, generarQRPropietario, toggleQR, eliminarQR, getCodigosQR,
    validarQR, registrarAccesoQR, type VehiculoPayload,
} from './actions'
import type { ResultadoScanQR } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2, Eye, X, AlertTriangle,
    QrCode, Camera, CheckCircle2, XCircle, Clock, RefreshCw, LogIn, LogOut,
    Building2, Phone, ToggleLeft, ToggleRight, User, BadgeCheck, Scan,
    Download, ChevronRight, ChevronDown, Building, UserRound, SlidersHorizontal,
} from 'lucide-react'
import QRCode from 'qrcode'
import { fmtCol } from '@/lib/utils'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8']

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:ring-2 focus:ring-gray-100 focus:border-gray-400
  bg-white placeholder:text-gray-300 text-gray-900 transition-all`
const labelClass = 'block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5'

function fmtCorto(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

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
}
type Titular = { torre: string; numero: string; titular_nombre: string | null; titular_telefono: string | null; titular_tipo: string | null }

// ── Ícono del tipo — solo lucide, sin emojis ───────────────────
function TipoIcon({ tipo, size = 16, className = '' }: { tipo: string; size?: number; className?: string }) {
    if (tipo === 'carro') return <Car size={size} className={className} strokeWidth={2} />
    if (tipo === 'bicicleta') return <Bike size={size} className={className} strokeWidth={2.4} />
    return <Bike size={size} className={className} strokeWidth={2} />
}

const TIPO_CFG: Record<string, { chip: string; accent: string; label: string }> = {
    carro: { chip: 'bg-slate-900 text-white', accent: 'bg-slate-900', label: 'Carro' },
    moto: { chip: 'bg-amber-500 text-white', accent: 'bg-amber-500', label: 'Moto' },
    bicicleta: { chip: 'bg-emerald-600 text-white', accent: 'bg-emerald-600', label: 'Bicicleta' },
}

// ── Imagen QR (canvas) ───────────────────────────────────────────
function QRImage({ codigo, size = 200 }: { codigo: string; size?: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
        if (canvasRef.current) {
            QRCode.toCanvas(canvasRef.current, codigo, { width: size, margin: 2, color: { dark: '#0a0a0a', light: '#ffffff' } }).catch(() => { })
        }
    }, [codigo, size])
    return <canvas ref={canvasRef} className="rounded-xl" />
}

function InfoChip({ icon, label, color }: { icon: React.ReactNode; label: string; color?: 'red' | 'amber' | 'gray' | 'blue' | 'emerald' }) {
    const cls = { red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-700', gray: 'bg-gray-100 text-gray-600', blue: 'bg-blue-50 text-blue-700', emerald: 'bg-emerald-50 text-emerald-700' }
    return <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${cls[color || 'gray']}`}>{icon} {label}</span>
}

// ── Tarjeta de vehículo — rediseño profesional ─────────────────
function VehiculoCard({ v, titular, isAdmin, tieneQR, onEdit, onDelete, onQR }: {
    v: Vehiculo; titular?: Titular; isAdmin: boolean; tieneQR: boolean
    onEdit: (v: Vehiculo) => void
    onDelete: (v: Vehiculo) => void
    onQR: (v: Vehiculo) => void
}) {
    const cfg = TIPO_CFG[v.tipo_vehiculo] || TIPO_CFG.carro
    return (
        <div className="group relative bg-white rounded-2xl border border-gray-200/80 hover:border-gray-300 hover:shadow-md transition-all duration-200 overflow-hidden">
            <div className={`h-[3px] w-full ${cfg.accent}`} />
            <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cfg.chip}`}>
                            <TipoIcon tipo={v.tipo_vehiculo} size={18} className="text-white" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-lg font-black tracking-wider text-gray-900 font-mono leading-none truncate">{v.placa}</p>
                            <p className="text-[11px] text-gray-400 font-semibold mt-1 uppercase tracking-wide">{cfg.label}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-gray-900 text-white">
                            T{v.torre}·{v.numero}
                        </span>
                        {tieneQR && (
                            <span title="Apartamento con QR activo" className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center">
                                <QrCode size={12} className="text-emerald-600" />
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 mb-1">
                    <UserRound size={13} className="text-gray-300 shrink-0" />
                    <p className="text-sm font-semibold text-gray-700 truncate">
                        {titular?.titular_nombre || <span className="text-gray-300 font-normal">Sin propietario registrado</span>}
                    </p>
                </div>
                {v.descripcion && (
                    <p className="text-xs text-gray-400 ml-[21px] truncate mb-1">{v.descripcion}</p>
                )}

                <div className="flex items-center gap-1.5 mt-2.5">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize
                        ${v.relacion === 'propietario' ? 'bg-gray-100 text-gray-500' : 'bg-violet-50 text-violet-600'}`}>
                        {v.relacion}
                    </span>
                </div>
            </div>

            {isAdmin && (
                <div className="border-t border-gray-100 grid grid-cols-3">
                    <button onClick={() => onQR(v)}
                        className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors border-r border-gray-100">
                        <QrCode size={13} /> QR
                    </button>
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
type Tab = 'vehiculos' | 'escanear' | 'qr'

export default function VehiculosPage() {
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilListo, setPerfilListo] = useState(false)
    const [isVigilante, setIsVigilante] = useState(false)
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([])
    const [titulares, setTitulares] = useState<Titular[]>([])
    const [cargando, setCargando] = useState(true)
    const [tab, setTab] = useState<Tab>('vehiculos')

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

    // QR por vehículo/apartamento
    const [codigosQR, setCodigosQR] = useState<any[]>([])
    const [cargandoQR, setCargandoQR] = useState(true)
    const [qrVehiculo, setQrVehiculo] = useState<Vehiculo | null>(null)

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
                .then(({ data }) => { setIsAdmin(data?.rol === 'admin'); setIsVigilante(data?.rol === 'vigilante' || data?.rol === 'admin'); setPerfilListo(true) })
        })
        cargarVehiculos()
        const ch = supabase.channel('vehiculos_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'vehiculos_residentes' }, cargarVehiculos)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'apartamentos' }, cargarVehiculos)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [cargarVehiculos])

    const cargarQR = useCallback(async () => {
        setCargandoQR(true)
        try { setCodigosQR(await getCodigosQR()) } catch { }
        setCargandoQR(false)
    }, [])

    useEffect(() => {
        if (!isAdmin) { setCargandoQR(false); return }
        cargarQR()
        const ch = supabase.channel('codigos_qr_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'codigos_qr' }, cargarQR)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [isAdmin, cargarQR])

    const titularDe = useCallback((torre: string, numero: string) =>
        titulares.find(t => t.torre === torre && t.numero === numero), [titulares])

    const qrActivoDe = useCallback((torre: string, numero: string) =>
        codigosQR.some(q => q.tipo === 'propietario' && q.activo && q.apartamento_torre === torre && q.apartamento_numero === numero), [codigosQR])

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

    const mostrarTabs = isAdmin || isVigilante

    return (
        <div className="min-h-dvh bg-slate-50">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Vehículos" />

                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-5 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Vehículos</h1>
                            <p className="text-sm text-gray-400 mt-0.5">
                                {isAdmin ? 'Gestiona vehículos, propietarios y accesos QR' : isVigilante ? 'Consulta vehículos y escanea códigos QR' : 'Consulta los vehículos registrados'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            {perfilListo && !isAdmin && !isVigilante && (
                                <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold text-gray-500">
                                    <Eye size={12} /> Solo lectura
                                </span>
                            )}
                            {mostrarTabs && (
                                <div className="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm">
                                    <button onClick={() => setTab('vehiculos')}
                                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                            ${tab === 'vehiculos' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                        <Car size={13} />Vehículos
                                    </button>
                                    {isVigilante && (
                                        <button onClick={() => setTab('escanear')}
                                            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                                ${tab === 'escanear' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                            <Scan size={13} />Escanear
                                        </button>
                                    )}
                                    {isAdmin && (
                                        <button onClick={() => setTab('qr')}
                                            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                                ${tab === 'qr' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                            <QrCode size={13} />Códigos QR
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {tab === 'escanear' && isVigilante && <PanelEscaneo />}
                    {tab === 'qr' && isAdmin && <PanelAdminQR codigosQR={codigosQR} cargando={cargandoQR} onRecargar={cargarQR} onIrAVehiculos={() => setTab('vehiculos')} />}

                    {tab === 'vehiculos' && (
                        <>
                            {/* ── STATS ──────────────────────────────────────────── */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                                {[
                                    { label: 'Total', value: resumen.total, icon: <SlidersHorizontal size={13} /> },
                                    { label: 'Carros', value: resumen.carros, icon: <Car size={13} /> },
                                    { label: 'Motos', value: resumen.motos, icon: <Bike size={13} /> },
                                    { label: 'Bicicletas', value: resumen.bicis, icon: <Bike size={13} /> },
                                ].map(({ label, value, icon }) => (
                                    <div key={label} className="bg-white rounded-2xl border border-gray-200/80 p-3 sm:p-4 min-w-0">
                                        <p className="flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1.5">
                                            <span className="text-gray-300">{icon}</span>{label}
                                        </p>
                                        <p className="text-2xl sm:text-3xl font-black text-gray-900 leading-none">{value}</p>
                                    </div>
                                ))}
                            </div>

                            {/* ── BÚSQUEDA UNIFICADA ──────────────────────────────── */}
                            <div className="bg-white rounded-2xl border border-gray-200/80 p-3 sm:p-4 space-y-3">
                                <div className="flex flex-col sm:flex-row gap-2.5">
                                    <div className="relative flex-1">
                                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            value={busqueda}
                                            onChange={e => setBusqueda(e.target.value)}
                                            placeholder="Buscar por apto (5-101), placa o propietario…"
                                            className="w-full pl-10 pr-9 py-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-gray-50 focus:bg-white text-gray-900 placeholder:text-gray-400 transition-colors"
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
                                    <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                                        {([
                                            ['todos', 'Todos', null],
                                            ['carro', 'Carros', <Car key="c" size={13} />],
                                            ['moto', 'Motos', <Bike key="m" size={13} />],
                                            ['bicicleta', 'Bicis', <Bike key="b" size={13} strokeWidth={2.4} />],
                                        ] as const).map(([val, label, icon]) => (
                                            <button key={val} onClick={() => setFiltroTipo(val)}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                                                    ${filtroTipo === val ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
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
                                    <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1 w-fit">
                                        {([['todos', 'Todas'], ['propietario', 'Propietario'], ['arrendatario', 'Arrendatario']] as const).map(([val, label]) => (
                                            <button key={val} onClick={() => setFiltroRelacion(val)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                                    ${filtroRelacion === val ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-800'}`}>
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
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                                {items.map(v => (
                                                    <VehiculoCard key={v.id} v={v} titular={titularDe(v.torre, v.numero)}
                                                        isAdmin={isAdmin} tieneQR={qrActivoDe(v.torre, v.numero)}
                                                        onEdit={abrirEditar} onDelete={setConfirmEliminar} onQR={setQrVehiculo} />
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Estado vacío */}
                            {!cargando && vehiculosFiltrados.length === 0 && (
                                <div className="bg-white rounded-2xl border border-gray-200/80 py-16 flex flex-col items-center text-center px-4">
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
                        </>
                    )}
                </main>
            </div>

            {/* ── MODAL CRUD VEHÍCULO ─────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-bold">{editando ? 'Editar vehículo' : 'Registrar vehículo'}</DialogTitle>
                        {editando && <p className="text-xs text-gray-400 mt-0.5 font-mono">{labelApto(editando.torre, editando.numero)} · {editando.placa}</p>}
                    </DialogHeader>
                    <form onSubmit={handleGuardar} className="px-5 py-5 space-y-4">
                        <div>
                            <label className={labelClass}>Tipo de vehículo <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'carro', label: 'Carro', icon: <Car size={20} /> },
                                    { value: 'moto', label: 'Moto', icon: <Bike size={20} /> },
                                    { value: 'bicicleta', label: 'Bici', icon: <Bike size={18} strokeWidth={2.4} /> },
                                ].map(({ value, label, icon }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, tipo_vehiculo: value }))}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all
                                            ${form.tipo_vehiculo === value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}>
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
                                {[{ value: 'propietario', label: 'Propietario' }, { value: 'arrendatario', label: 'Arrendatario' }].map(({ value, label }) => (
                                    <button key={value} type="button" onClick={() => setForm(f => ({ ...f, relacion: value }))}
                                        className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all
                                            ${form.relacion === value ? 'border-gray-800 bg-gray-900 text-white' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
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
                        <p className="text-xs text-gray-400 mb-6">{confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · {confirmEliminar?.tipo_vehiculo}</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 active:scale-[0.97] transition-all">Eliminar</button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ── MODAL QR DEL APARTAMENTO (desde la tarjeta del vehículo) ── */}
            <Dialog open={!!qrVehiculo} onOpenChange={() => setQrVehiculo(null)}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    {qrVehiculo && (
                        <>
                            <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                                <DialogTitle className="text-base font-semibold">Código QR · {labelApto(qrVehiculo.torre, qrVehiculo.numero)}</DialogTitle>
                                <p className="text-xs text-gray-400 mt-0.5">{titularDe(qrVehiculo.torre, qrVehiculo.numero)?.titular_nombre || 'Sin propietario registrado'}</p>
                            </DialogHeader>
                            <div className="px-5 py-5">
                                {(() => {
                                    const tit = titularDe(qrVehiculo.torre, qrVehiculo.numero)
                                    if (!tit?.titular_nombre) {
                                        return <p className="text-sm text-gray-400 text-center py-4">Registra primero el propietario del apartamento en la sección de Propietarios.</p>
                                    }
                                    const qr = codigosQR.find(q => q.tipo === 'propietario' && q.apartamento_torre === qrVehiculo.torre && q.apartamento_numero === qrVehiculo.numero && q.activo)
                                        || codigosQR.find(q => q.tipo === 'propietario' && q.apartamento_torre === qrVehiculo.torre && q.apartamento_numero === qrVehiculo.numero)
                                    return (
                                        <QRApartamentoBlock
                                            torre={qrVehiculo.torre} numero={qrVehiculo.numero}
                                            titular={{ nombre: tit.titular_nombre, tipo: tit.titular_tipo || 'propietario' }}
                                            qr={qr} cargando={cargandoQR} onCambio={cargarQR}
                                        />
                                    )
                                })()}
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// BLOQUE DE QR — generar / ver / activar-desactivar
// ════════════════════════════════════════════════════════════════
function QRApartamentoBlock({ torre, numero, titular, qr, cargando, onCambio }: {
    torre: string; numero: string
    titular: { nombre: string; tipo: string }
    qr: any | null; cargando: boolean; onCambio: () => void
}) {
    const [generando, setGenerando] = useState(false)
    const [error, setError] = useState('')
    const [mostrarQR, setMostrarQR] = useState(false)
    const [toggling, setToggling] = useState(false)
    const [opciones, setOpciones] = useState(false)
    const [vencimiento, setVencimiento] = useState('')

    useEffect(() => { setMostrarQR(false); setOpciones(false); setVencimiento(''); setError('') }, [torre, numero])

    const vencido = qr?.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()

    const handleGenerar = async () => {
        setGenerando(true); setError('')
        try {
            await generarQRPropietario({ torre, numero, nombre_arrendatario: titular.tipo === 'arrendatario' ? titular.nombre : undefined, fecha_vencimiento: vencimiento || undefined })
            setMostrarQR(true); onCambio()
        } catch (err: any) { setError(err.message || 'No se pudo generar el QR.') }
        setGenerando(false)
    }
    const handleToggle = async () => {
        if (!qr) return
        setToggling(true)
        try { await toggleQR(qr.id, !qr.activo); onCambio() } catch (err: any) { setError(err.message) }
        setToggling(false)
    }
    const descargar = () => {
        const c = document.getElementById(`qr-canvas-${qr?.id || 'nuevo'}`)?.querySelector('canvas') as HTMLCanvasElement
        if (c) { const a = document.createElement('a'); a.download = `qr-T${torre}-${numero}.png`; a.href = c.toDataURL(); a.click() }
    }

    if (cargando) return <div className="h-16 rounded-xl bg-gray-50 animate-pulse" />

    if (qr) return (
        <div className={`rounded-xl border p-4 space-y-3 ${qr.activo && !vencido ? 'bg-emerald-50/60 border-emerald-100' : 'bg-gray-50 border-gray-200'}`}>
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    {vencido ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700"><Clock size={9} />Vencido</span>
                        : qr.activo ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700"><BadgeCheck size={9} />Activo</span>
                            : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-200 text-gray-600">Inactivo</span>}
                    <span className="text-[11px] text-gray-400">Creado {fmtCorto(qr.created_at)}</span>
                </div>
                <button type="button" onClick={() => setMostrarQR(v => !v)} className="text-xs font-semibold text-gray-600 hover:text-gray-900 flex items-center gap-1">
                    {mostrarQR ? 'Ocultar' : 'Ver QR'} <ChevronRight size={12} className={`transition-transform ${mostrarQR ? 'rotate-90' : ''}`} />
                </button>
            </div>
            {qr.visitante_nombre && <p className="text-xs text-amber-600"><span className="font-semibold">Arrendatario en el QR:</span> {qr.visitante_nombre}</p>}
            {mostrarQR && (
                <div className="flex flex-col items-center gap-3 pt-1">
                    <div id={`qr-canvas-${qr.id}`} className="p-3 bg-white rounded-2xl border border-gray-100">
                        <QRImage codigo={qr.codigo} size={160} />
                    </div>
                    <button type="button" onClick={descargar}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-white transition-colors">
                        <Download size={13} /> Descargar
                    </button>
                </div>
            )}
            <div className="flex gap-2 pt-1 border-t border-gray-100/80">
                <button type="button" onClick={handleToggle} disabled={toggling || vencido}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-40">
                    {qr.activo ? <ToggleRight size={14} className="text-emerald-500" /> : <ToggleLeft size={14} />}
                    {toggling ? 'Actualizando…' : qr.activo ? 'Desactivar' : 'Activar'}
                </button>
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
        </div>
    )

    return (
        <div className="rounded-xl border border-dashed border-gray-200 p-4 space-y-3">
            <p className="text-xs text-gray-400">Este apartamento aún no tiene un código QR. Se genera al instante, para {titular.nombre}.</p>
            <button type="button" onClick={() => setOpciones(v => !v)} className="text-[11px] font-semibold text-gray-400 hover:text-gray-600 transition-colors">
                {opciones ? 'Ocultar opciones' : '+ Fecha de vencimiento (opcional)'}
            </button>
            {opciones && (
                <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900" />
            )}
            {error && (
                <div className="flex items-center gap-2 p-2.5 bg-red-50 rounded-lg">
                    <XCircle size={13} className="text-red-400 shrink-0" />
                    <p className="text-xs text-red-600">{error}</p>
                </div>
            )}
            <button type="button" onClick={handleGenerar} disabled={generando}
                className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {generando ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generando…</> : <><QrCode size={15} />Generar código QR</>}
            </button>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL DE ESCANEO (vigilantes / admin)
// ════════════════════════════════════════════════════════════════
function PanelEscaneo() {
    const [modo, setModo] = useState<'idle' | 'camara' | 'resultado'>('idle')
    const [resultado, setResultado] = useState<ResultadoScanQR | null>(null)
    const [procesando, setProcesando] = useState(false)
    const [accionHecha, setAccionHecha] = useState<'entrada' | 'salida' | null>(null)
    const [placaSelec, setPlacaSelec] = useState('')
    const [vigilanteId, setVigilanteId] = useState('')
    const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
    const [pendienteCobro, setPendienteCobro] = useState<{ snap: any } | null>(null)
    const [config, setConfig] = useState<{ tarifa_carro: number; tarifa_moto: number } | null>(null)
    const [errorAcceso, setErrorAcceso] = useState('')
    const videoRef = useRef<HTMLVideoElement>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const scanIntervalRef = useRef<NodeJS.Timeout | null>(null)

    useEffect(() => {
        getVigilantesQR().then(setVigilantes).catch(() => { })
        const supabase = createClient()
        supabase.from('configuracion').select('tarifa_carro, tarifa_moto').single()
            .then(({ data }) => { if (data) setConfig(data) })
    }, [])

    const detenerCamara = useCallback(() => {
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
        if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null }
    }, [])

    const abrirCamara = useCallback(async () => {
        setModo('camara'); setResultado(null); setAccionHecha(null); setPlacaSelec(''); setErrorAcceso('')
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
            streamRef.current = stream
            if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play() }
            // @ts-ignore
            if ('BarcodeDetector' in window) {
                // @ts-ignore
                const detector = new BarcodeDetector({ formats: ['qr_code'] })
                scanIntervalRef.current = setInterval(async () => {
                    if (!videoRef.current || videoRef.current.readyState < 2) return
                    try {
                        const barcodes = await detector.detect(videoRef.current)
                        if (barcodes.length > 0) { detenerCamara(); await procesarCodigo(barcodes[0].rawValue) }
                    } catch { }
                }, 300)
            }
        } catch {
            setModo('idle')
            alert('No se pudo acceder a la cámara. Verifica los permisos del navegador.')
        }
    }, [detenerCamara])

    const procesarCodigo = useCallback(async (codigo: string) => {
        setProcesando(true); setModo('resultado')
        const res = await validarQR(codigo)
        setResultado(res); setProcesando(false)
    }, [])

    const buildSnap = () => {
        if (!resultado?.ok) return null
        const snap: any = { tipo: resultado.tipo }
        if (resultado.tipo === 'propietario') {
            snap.titular = resultado.apartamento?.titular_nombre
            snap.arrendatario = resultado.qr.visitante_nombre || null
            snap.torre = resultado.qr.apartamento_torre
            snap.numero = resultado.qr.apartamento_numero
            snap.placa = placaSelec || resultado.vehiculos[0]?.placa
            snap.tipo_vehiculo = resultado.vehiculos.find((v: any) => v.placa === placaSelec)?.tipo_vehiculo || resultado.vehiculos[0]?.tipo_vehiculo
        } else {
            snap.visitante_nombre = resultado.qr.visitante_nombre
            snap.celular = resultado.qr.visitante_celular
            snap.visita_a = resultado.qr.visita_a
            snap.placa = resultado.qr.placa || 'QR-VISIT'
            snap.tipo_vehiculo = resultado.qr.tipo_vehiculo || 'carro'
        }
        return snap
    }

    const registrarAcceso = async (tipoAcceso: 'entrada' | 'salida') => {
        if (!resultado?.ok) return
        const snap = buildSnap()
        if (!snap) return
        if (tipoAcceso === 'salida' && resultado.tipo === 'visitante') { setPendienteCobro({ snap }); return }
        await ejecutarRegistro(tipoAcceso, snap)
    }

    const ejecutarRegistro = async (tipoAcceso: 'entrada' | 'salida', snap: any, estadoPago?: 'pagado' | 'pendiente', valorCobrado?: number, motivoPendiente?: string) => {
        setProcesando(true)
        try {
            await registrarAccesoQR({
                codigo_qr_id: resultado!.ok ? resultado!.qr.id : '', tipo_acceso: tipoAcceso,
                placa: snap.placa, tipo_vehiculo: snap.tipo_vehiculo, info_snapshot: snap,
                vigilante_id: vigilanteId || undefined, estado_pago: estadoPago, valor_cobrado: valorCobrado, motivo_pendiente: motivoPendiente,
            })
            setPendienteCobro(null); setAccionHecha(tipoAcceso)
        } catch (err: any) { setErrorAcceso(err.message || 'Error al registrar acceso') }
        setProcesando(false)
    }

    const resetear = () => { setModo('idle'); setResultado(null); setAccionHecha(null); setErrorAcceso('') }
    useEffect(() => () => detenerCamara(), [detenerCamara])

    return (
        <>
            {errorAcceso && (
                <div className="flex items-center gap-3 px-4 py-3 bg-red-50 border border-red-100 rounded-2xl">
                    <AlertTriangle size={15} className="text-red-400 shrink-0" />
                    <p className="text-sm text-red-600 flex-1">{errorAcceso}</p>
                    <button onClick={() => setErrorAcceso('')} className="text-red-300 hover:text-red-500 transition-colors"><X size={14} /></button>
                </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(resultado || procesando) && (
                    <div className="lg:hidden">
                        <PanelResultado resultado={resultado} procesando={procesando} accionHecha={accionHecha} placaSelec={placaSelec}
                            onPlacaChange={setPlacaSelec} onRegistrar={registrarAcceso} vigilantes={vigilantes} vigilanteId={vigilanteId}
                            onVigilanteChange={setVigilanteId} onReset={resetear} />
                    </div>
                )}
                <div className="space-y-3">
                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Camera size={15} className="text-gray-400" />
                                <h2 className="font-semibold text-gray-900 text-sm">Escáner QR</h2>
                            </div>
                            {modo === 'camara' && (
                                <button onClick={() => { detenerCamara(); setModo('idle') }} className="p-1.5 text-gray-400 hover:text-gray-700 transition-colors rounded-lg hover:bg-gray-50">
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                        <div className="p-5">
                            {modo === 'idle' && (
                                <div className="flex flex-col items-center gap-5 py-8">
                                    <div className="relative">
                                        <div className="w-28 h-28 rounded-3xl bg-gray-900 flex items-center justify-center shadow-lg">
                                            <QrCode size={52} className="text-white" />
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center shadow-md">
                                            <Camera size={16} className="text-white" />
                                        </div>
                                    </div>
                                    <div className="text-center">
                                        <p className="font-bold text-gray-900 text-base">Listo para escanear</p>
                                        <p className="text-sm text-gray-400 mt-1">Abre la cámara y apunta<br />al código QR del residente</p>
                                    </div>
                                    <button onClick={abrirCamara}
                                        className="flex items-center gap-2.5 px-6 py-3.5 bg-gray-900 text-white rounded-2xl text-sm font-bold hover:bg-gray-800 transition-colors shadow-sm active:scale-[0.97]">
                                        <Camera size={18} /> Abrir cámara
                                    </button>
                                </div>
                            )}
                            {modo === 'camara' && (
                                <div className="relative">
                                    <video ref={videoRef} className="w-full rounded-2xl bg-black aspect-video object-cover" muted playsInline />
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                        <div className="w-52 h-52 relative">
                                            <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                                            <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                                            <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                                            <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                                            <div className="absolute inset-x-4 top-1/2 h-0.5 bg-emerald-400/70 animate-pulse" />
                                        </div>
                                    </div>
                                    <p className="text-center text-xs text-white/80 mt-2 font-medium">Apunta la cámara al código QR</p>
                                </div>
                            )}
                            {modo === 'resultado' && (
                                <div className="flex flex-col items-center gap-3 py-4">
                                    <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                                        <CheckCircle2 size={28} className="text-emerald-500" />
                                    </div>
                                    <p className="text-sm text-gray-500 font-medium">QR escaneado</p>
                                    <button onClick={resetear}
                                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                                        <RefreshCw size={14} /> Escanear otro
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                    {modo === 'idle' && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-blue-50 border border-blue-100 rounded-2xl">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                                <Scan size={13} className="text-blue-600" />
                            </div>
                            <p className="text-xs text-blue-700 leading-relaxed">
                                <span className="font-semibold">¿Cómo funciona?</span> El sistema detecta el QR automáticamente al apuntar la cámara. No necesitas tocar nada.
                            </p>
                        </div>
                    )}
                </div>
                <div className="hidden lg:block">
                    <PanelResultado resultado={resultado} procesando={procesando} accionHecha={accionHecha} placaSelec={placaSelec}
                        onPlacaChange={setPlacaSelec} onRegistrar={registrarAcceso} vigilantes={vigilantes} vigilanteId={vigilanteId}
                        onVigilanteChange={setVigilanteId} onReset={resetear} />
                </div>
            </div>
            {pendienteCobro && resultado?.ok && (
                <ModalCobroQR snap={pendienteCobro.snap} config={config} ultimaEntrada={resultado.ultimoAcceso}
                    onConfirm={(estado, valor, motivo) => ejecutarRegistro('salida', pendienteCobro.snap, estado, valor, motivo)}
                    onClose={() => setPendienteCobro(null)} />
            )}
        </>
    )
}

function PanelResultado({ resultado, procesando, accionHecha, placaSelec, onPlacaChange, onRegistrar, vigilantes, vigilanteId, onVigilanteChange, onReset }: {
    resultado: ResultadoScanQR | null; procesando: boolean; accionHecha: 'entrada' | 'salida' | null
    placaSelec: string; onPlacaChange: (p: string) => void; onRegistrar: (tipo: 'entrada' | 'salida') => void
    vigilantes: { id: string; nombre: string }[]; vigilanteId: string; onVigilanteChange: (id: string) => void; onReset: () => void
}) {
    if (procesando && !resultado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 flex flex-col items-center gap-4">
                <div className="w-12 h-12 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
                <p className="text-sm text-gray-500 font-medium">Validando código QR…</p>
            </div>
        )
    }
    if (resultado && !resultado.ok) {
        const colores: Record<string, string> = { INVALIDO: 'bg-red-50 border-red-100', INACTIVO: 'bg-gray-50 border-gray-200', VENCIDO: 'bg-amber-50 border-amber-100', ERROR: 'bg-red-50 border-red-100' }
        const iconos: Record<string, React.ReactNode> = {
            INVALIDO: <XCircle size={28} className="text-red-500" />, INACTIVO: <X size={28} className="text-gray-500" />,
            VENCIDO: <Clock size={28} className="text-amber-500" />, ERROR: <AlertTriangle size={28} className="text-red-400" />,
        }
        const codigo = resultado.codigo_error || 'ERROR'
        return (
            <div className={`rounded-2xl border p-6 flex flex-col items-center gap-4 ${colores[codigo] || colores.ERROR}`}>
                <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-sm">{iconos[codigo] || iconos.ERROR}</div>
                <div className="text-center">
                    <p className="font-bold text-gray-900 text-base">Acceso no permitido</p>
                    <p className="text-sm text-gray-600 mt-1">{resultado.error}</p>
                </div>
                <button onClick={onReset} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-white transition-colors">
                    <RefreshCw size={14} /> Escanear otro
                </button>
            </div>
        )
    }
    if (resultado?.ok && accionHecha) {
        const esEntrada = accionHecha === 'entrada'
        return (
            <div className={`rounded-2xl border p-8 flex flex-col items-center gap-4 ${esEntrada ? 'bg-emerald-50 border-emerald-100' : 'bg-gray-50 border-gray-200'}`}>
                <div className={`w-20 h-20 rounded-full flex items-center justify-center shadow-md ${esEntrada ? 'bg-emerald-500' : 'bg-gray-800'}`}>
                    {esEntrada ? <LogIn size={36} className="text-white" /> : <LogOut size={36} className="text-white" />}
                </div>
                <div className="text-center">
                    <p className={`font-black text-2xl ${esEntrada ? 'text-emerald-700' : 'text-gray-800'}`}>{esEntrada ? '¡Entrada!' : '¡Salida!'}</p>
                    <p className="text-sm text-gray-600 mt-1 font-medium">{resultado.tipo === 'propietario' ? resultado.apartamento?.titular_nombre : resultado.qr.visitante_nombre}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Acceso registrado exitosamente</p>
                </div>
                <button onClick={onReset} className="mt-2 flex items-center gap-2 px-5 py-3 rounded-2xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 transition-colors active:scale-[0.97]">
                    <Camera size={16} /> Escanear otro
                </button>
            </div>
        )
    }
    if (!resultado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
                <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center"><Scan size={28} className="text-gray-200" /></div>
                <p className="text-sm font-semibold text-gray-400">Esperando escaneo</p>
                <p className="text-xs text-gray-300">El resultado del QR aparecerá aquí</p>
            </div>
        )
    }
    const esPropietario = resultado.tipo === 'propietario'
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className={`px-5 py-4 flex items-center gap-3 ${esPropietario ? 'bg-blue-600' : 'bg-violet-600'}`}>
                <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    {esPropietario ? <Building2 size={20} className="text-white" /> : <User size={20} className="text-white" />}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">{esPropietario ? 'Propietario / Residente' : 'Visitante autorizado'}</p>
                    <p className="font-black text-white text-base leading-tight truncate">{esPropietario ? resultado.apartamento?.titular_nombre || '—' : resultado.qr.visitante_nombre}</p>
                </div>
                <BadgeCheck size={20} className="text-white/80 shrink-0" />
            </div>
            <div className="p-5 space-y-4">
                {esPropietario && (
                    <>
                        <div className="flex flex-wrap gap-2">
                            <InfoChip icon={<Building2 size={11} />} label={`T${resultado.qr.apartamento_torre} · Apto ${resultado.qr.apartamento_numero}`} color="blue" />
                            {resultado.apartamento?.titular_telefono && <InfoChip icon={<Phone size={11} />} label={resultado.apartamento.titular_telefono} />}
                        </div>
                        {resultado.qr.visitante_nombre && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-xl">
                                <User size={12} className="text-amber-500 shrink-0" />
                                <p className="text-xs text-amber-700"><span className="font-semibold">Arrendatario:</span> {resultado.qr.visitante_nombre}</p>
                            </div>
                        )}
                        {resultado.vehiculos.length > 0 && (
                            <div>
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">{resultado.vehiculos.length > 1 ? 'Selecciona el vehículo' : 'Vehículo'}</p>
                                <div className="space-y-1.5">
                                    {resultado.vehiculos.map((v: any) => (
                                        <button key={v.placa} onClick={() => onPlacaChange(v.placa)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${placaSelec === v.placa ? 'border-blue-400 bg-blue-50' : 'border-gray-100 bg-gray-50 hover:border-gray-200'}`}>
                                            {v.tipo_vehiculo === 'moto' ? <Bike size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400'} /> : <Car size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400'} />}
                                            <div className="flex-1">
                                                <p className="font-bold text-sm text-gray-900">{v.placa}</p>
                                                <p className="text-[10px] text-gray-400 capitalize">{v.tipo_vehiculo} · {v.relacion}</p>
                                            </div>
                                            {placaSelec === v.placa && <div className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />}
                                        </button>
                                    ))}
                                </div>
                                {resultado.vehiculos.length > 1 && !placaSelec && <p className="text-[10px] text-amber-600 mt-1.5 font-medium">↑ Selecciona el vehículo que ingresa o sale</p>}
                            </div>
                        )}
                    </>
                )}
                {!esPropietario && (
                    <div className="flex flex-wrap gap-2">
                        {resultado.qr.visitante_celular && <InfoChip icon={<Phone size={11} />} label={resultado.qr.visitante_celular} />}
                        {resultado.qr.visita_a && <InfoChip icon={<Building2 size={11} />} label={`Visita: ${resultado.qr.visita_a}`} color="blue" />}
                        {resultado.qr.tipo_vehiculo && <InfoChip icon={resultado.qr.tipo_vehiculo === 'moto' ? <Bike size={11} /> : <Car size={11} />} label={`${resultado.qr.tipo_vehiculo}${resultado.qr.placa ? ` · ${resultado.qr.placa}` : ''}`} />}
                    </div>
                )}
                {resultado.ultimoAcceso && (
                    <div className="flex items-center gap-2 text-[11px] text-gray-400 px-3 py-2 bg-gray-50 rounded-xl">
                        <Clock size={12} />
                        <span>Último acceso: <span className="font-semibold">{resultado.ultimoAcceso.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'}</span> · {fmtCorto(resultado.ultimoAcceso.fecha_acceso)}</span>
                    </div>
                )}
                <div>
                    <label className="block text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Vigilante que registra <span className="text-red-400">*</span></label>
                    <select value={vigilanteId} onChange={e => onVigilanteChange(e.target.value)}
                        className={`w-full px-3 py-3 text-sm rounded-xl border-2 focus:outline-none bg-white text-gray-900 transition-colors font-medium ${!vigilanteId ? 'border-red-200 bg-red-50' : 'border-gray-200'}`}>
                        <option value="">— Selecciona tu nombre —</option>
                        {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                    </select>
                    {!vigilanteId && <p className="text-[10px] text-red-500 mt-1">Selecciona tu nombre para poder registrar</p>}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                    <button onClick={() => onRegistrar('salida')} disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className="flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.97] bg-gray-900 text-white hover:bg-gray-800 shadow-md disabled:opacity-40 disabled:cursor-not-allowed">
                        <LogOut size={16} /> Salida
                    </button>
                    <button onClick={() => onRegistrar('entrada')} disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className="flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.97] bg-emerald-500 text-white hover:bg-emerald-600 shadow-md disabled:opacity-40 disabled:cursor-not-allowed">
                        <LogIn size={16} /> Entrada
                    </button>
                </div>
            </div>
        </div>
    )
}

function ModalCobroQR({ snap, config, ultimaEntrada, onConfirm, onClose }: {
    snap: any; config: { tarifa_carro: number; tarifa_moto: number } | null; ultimaEntrada: any
    onConfirm: (estado: 'pagado' | 'pendiente', valor: number, motivo?: string) => void; onClose: () => void
}) {
    const [opcion, setOpcion] = useState<'pagado' | 'pendiente' | null>(null)
    const [motivo, setMotivo] = useState('')
    const [loading, setLoading] = useState(false)
    const valor = (() => {
        if (!ultimaEntrada?.fecha_acceso || !config) return 0
        const mins = Math.floor((Date.now() - new Date(ultimaEntrada.fecha_acceso).getTime()) / 60000)
        const horas = mins / 60
        if (horas <= 2) return 0
        const bloques = Math.ceil(horas / 12)
        const tarifa = snap.tipo_vehiculo === 'moto' ? config.tarifa_moto : config.tarifa_carro
        return bloques * tarifa
    })()
    const handleConfirm = async () => {
        if (!opcion || (opcion === 'pendiente' && !motivo.trim())) return
        setLoading(true); await onConfirm(opcion, valor, motivo.trim() || undefined); setLoading(false)
    }
    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100">
                    <div>
                        <h2 className="font-bold text-gray-900">Registrar salida</h2>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {snap.visitante_nombre} · <span className="font-bold text-gray-700">{snap.placa}</span>
                            {valor > 0 && <> · <span className="font-bold text-emerald-700">{fmtPesos(valor)}</span></>}
                            {valor === 0 && <> · <span className="text-emerald-600 font-semibold">Gratis</span></>}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"><X size={18} /></button>
                </div>
                <div className="px-5 py-5 space-y-3">
                    {(['pagado', 'pendiente'] as const).map(op => (
                        <button key={op} onClick={() => setOpcion(op)}
                            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left ${opcion === op ? op === 'pagado' ? 'border-emerald-400 bg-emerald-50' : 'border-amber-400 bg-amber-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opcion === op ? op === 'pagado' ? 'bg-emerald-100' : 'bg-amber-100' : 'bg-gray-100'}`}>
                                {op === 'pagado' ? <CheckCircle2 size={20} className={opcion === op ? 'text-emerald-600' : 'text-gray-400'} /> : <AlertTriangle size={20} className={opcion === op ? 'text-amber-600' : 'text-gray-400'} />}
                            </div>
                            <div>
                                <p className={`font-semibold text-sm ${opcion === op ? op === 'pagado' ? 'text-emerald-800' : 'text-amber-800' : 'text-gray-800'}`}>{op === 'pagado' ? 'Pagó de inmediato' : 'Quedó pendiente'}</p>
                                <p className="text-xs text-gray-400 mt-0.5">{op === 'pagado' ? 'Canceló el valor al salir' : 'El pago se realizará después'}</p>
                            </div>
                            {opcion === op && <div className={`ml-auto w-4 h-4 rounded-full shrink-0 ${op === 'pagado' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
                        </button>
                    ))}
                    {opcion === 'pendiente' && (
                        <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo del pendiente (obligatorio)"
                            className="w-full px-3 py-2.5 text-sm rounded-xl border border-amber-200 focus:outline-none focus:border-amber-400 bg-amber-50 text-gray-900 placeholder:text-amber-300" />
                    )}
                    <button onClick={handleConfirm} disabled={!opcion || loading || (opcion === 'pendiente' && !motivo.trim())}
                        className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
                        {loading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Registrando…</> : 'Confirmar salida'}
                    </button>
                </div>
            </div>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL ADMIN — Gestión de QRs
// ════════════════════════════════════════════════════════════════
function PanelAdminQR({ codigosQR, cargando, onRecargar, onIrAVehiculos }: {
    codigosQR: any[]; cargando: boolean; onRecargar: () => void; onIrAVehiculos: () => void
}) {
    const [qrSelec, setQrSelec] = useState<any | null>(null)
    const [toggling, setToggling] = useState<string | null>(null)
    const [eliminando, setEliminando] = useState<string | null>(null)
    const [confirmElim, setConfirmElim] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<'todos' | 'propietario' | 'visitante'>('todos')
    const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activo' | 'inactivo'>('todos')

    const handleToggle = async (id: string, activo: boolean) => {
        setToggling(id)
        try { await toggleQR(id, !activo); onRecargar() } catch (e: any) { alert(e.message) }
        setToggling(null)
    }
    const handleEliminar = async (id: string) => {
        setEliminando(id)
        try { await eliminarQR(id); setConfirmElim(null); onRecargar() } catch (e: any) { alert(e.message) }
        setEliminando(null)
    }

    const qrsFiltrados = codigosQR.filter(q => {
        const vencido = q.fecha_vencimiento && new Date(q.fecha_vencimiento) < new Date()
        const matchTipo = filtroTipo === 'todos' || q.tipo === filtroTipo
        const matchEstado = filtroEstado === 'todos' || (filtroEstado === 'activo' && q.activo && !vencido) || (filtroEstado === 'inactivo' && (!q.activo || vencido))
        const matchBusq = !busqueda.trim() || (() => {
            const b = busqueda.toLowerCase()
            return q.apartamento_torre?.toLowerCase().includes(b) || q.apartamento_numero?.toLowerCase().includes(b) || q.visitante_nombre?.toLowerCase().includes(b) || `t${q.apartamento_torre}-${q.apartamento_numero}`.includes(b)
        })()
        return matchTipo && matchEstado && matchBusq
    })

    const propietarios = qrsFiltrados.filter(q => q.tipo === 'propietario')
    const visitantes = qrsFiltrados.filter(q => q.tipo === 'visitante')

    return (
        <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                    <p className="text-sm font-bold text-gray-900">Códigos QR generados</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                        <span className="text-gray-600 font-semibold">{codigosQR.length}</span> en total ·{' '}
                        <span className="text-emerald-500 font-semibold">{codigosQR.filter(q => q.activo).length}</span> activos
                    </p>
                </div>
                <button onClick={onIrAVehiculos}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-gray-800 transition-colors shrink-0">
                    <QrCode size={14} /> Generar QR de un vehículo
                </button>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por torre, apto o nombre…"
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-gray-50 text-gray-900 transition-colors" />
                </div>
                <div className="flex gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                    {([['todos', 'Todos'], ['propietario', 'Prop.'], ['visitante', 'Vis.']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroTipo(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${filtroTipo === val ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-400 hover:text-gray-600'}`}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                    {([['todos', 'Todos'], ['activo', 'Activos'], ['inactivo', 'Inactivos']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroEstado(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${filtroEstado === val ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-400 hover:text-gray-600'}`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {cargando ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="bg-white rounded-2xl border border-gray-100 h-40 animate-pulse" />)}
                </div>
            ) : qrsFiltrados.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-12 flex flex-col items-center gap-3">
                    <QrCode size={36} className="text-gray-200" />
                    <p className="text-sm font-semibold text-gray-400">{codigosQR.length === 0 ? 'No hay QRs generados todavía' : 'Sin resultados para los filtros'}</p>
                    {codigosQR.length === 0 && (
                        <button onClick={onIrAVehiculos} className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline underline-offset-2">
                            Ir a la lista de vehículos para generar el primero
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-5">
                    {propietarios.length > 0 && (
                        <div>
                            <div className="flex items-center gap-2 mb-3 px-1">
                                <div className="w-5 h-5 rounded-md bg-blue-100 flex items-center justify-center"><Building2 size={11} className="text-blue-600" /></div>
                                <h3 className="text-sm font-bold text-gray-700">Propietarios</h3>
                                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{propietarios.length}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {propietarios.map(q => <TarjetaQR key={q.id} qr={q} onToggle={handleToggle} toggling={toggling} onVer={setQrSelec} onEliminar={setConfirmElim} />)}
                            </div>
                        </div>
                    )}
                    {visitantes.length > 0 && (
                        <div>
                            <div className="flex items-center gap-2 mb-3 px-1">
                                <div className="w-5 h-5 rounded-md bg-violet-100 flex items-center justify-center"><User size={11} className="text-violet-600" /></div>
                                <h3 className="text-sm font-bold text-gray-700">Visitantes</h3>
                                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{visitantes.length}</span>
                                <span className="text-[10px] text-gray-400 ml-1">· ya no se pueden crear, solo consultar/desactivar</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {visitantes.map(q => <TarjetaQR key={q.id} qr={q} onToggle={handleToggle} toggling={toggling} onVer={setQrSelec} onEliminar={setConfirmElim} soloConsulta />)}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {qrSelec && <ModalVerQR qr={qrSelec} onClose={() => setQrSelec(null)} />}

            {confirmElim && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmElim(null)} />
                    <div className="relative bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center"><Trash2 size={18} className="text-red-500" /></div>
                            <div><p className="font-bold text-gray-900">¿Eliminar QR?</p><p className="text-xs text-gray-400">Esta acción no se puede deshacer</p></div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setConfirmElim(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
                            <button onClick={() => handleEliminar(confirmElim)} disabled={eliminando === confirmElim}
                                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold hover:bg-red-600 transition-colors disabled:opacity-60">
                                {eliminando === confirmElim ? 'Eliminando…' : 'Sí, eliminar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

function TarjetaQR({ qr, onToggle, toggling, onVer, onEliminar, soloConsulta = false }: {
    qr: any; onToggle: (id: string, activo: boolean) => void; toggling: string | null
    onVer: (qr: any) => void; onEliminar: (id: string) => void; soloConsulta?: boolean
}) {
    const vencido = qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    const esPropietario = qr.tipo === 'propietario'
    const activo = qr.activo && !vencido
    return (
        <div className={`rounded-2xl border overflow-hidden transition-all duration-150 hover:shadow-md hover:-translate-y-0.5 ${!activo ? 'bg-gray-50 border-gray-200 opacity-75' : esPropietario ? 'bg-white border-blue-100' : 'bg-white border-violet-100'}`}>
            <div className={`h-1 w-full ${!activo ? 'bg-gray-200' : esPropietario ? 'bg-blue-500' : 'bg-violet-500'}`} />
            <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                            {esPropietario ? <Building2 size={13} className="text-blue-500 shrink-0" /> : <User size={13} className="text-violet-500 shrink-0" />}
                            <p className="font-black text-gray-900 text-base leading-none">{esPropietario ? `T${qr.apartamento_torre}-${qr.apartamento_numero}` : qr.visitante_nombre}</p>
                        </div>
                        {esPropietario && qr.visitante_nombre && <p className="text-xs text-amber-600 font-medium ml-4">Arrendatario: {qr.visitante_nombre}</p>}
                        {!esPropietario && qr.visita_a && <p className="text-xs text-gray-400 ml-4 truncate">{qr.visita_a}</p>}
                    </div>
                    {vencido ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 shrink-0"><Clock size={9} />Vencido</span>
                        : activo ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0"><BadgeCheck size={9} />Activo</span>
                            : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 shrink-0">Inactivo</span>}
                </div>
                <p className="text-[10px] text-gray-400">Creado {fmtCorto(qr.created_at)}{qr.fecha_vencimiento && ` · Vence ${fmtCorto(qr.fecha_vencimiento)}`}</p>
                <div className="flex items-center gap-1.5 pt-1 border-t border-gray-100">
                    <button onClick={() => onVer(qr)} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-gray-50 hover:bg-gray-100 transition-colors border border-gray-200">
                        <QrCode size={13} /> Ver QR
                    </button>
                    <button onClick={() => onToggle(qr.id, qr.activo)} disabled={toggling === qr.id || vencido} title={qr.activo ? 'Desactivar' : 'Activar'}
                        className={`flex items-center justify-center w-9 h-9 rounded-xl border transition-colors disabled:opacity-40 ${qr.activo ? 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100' : 'bg-gray-100 border-gray-200 text-gray-400 hover:bg-gray-200'}`}>
                        {qr.activo ? <ToggleRight size={17} /> : <ToggleLeft size={17} />}
                    </button>
                    {!soloConsulta && (
                        <button onClick={() => onEliminar(qr.id)} title="Eliminar QR"
                            className="flex items-center justify-center w-9 h-9 rounded-xl border border-gray-200 bg-white text-gray-400 hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-colors">
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

function ModalVerQR({ qr, onClose }: { qr: any; onClose: () => void }) {
    const vencido = qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl flex flex-col items-center gap-5">
                <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"><X size={16} /></button>
                <div className="text-center">
                    <p className="font-black text-gray-900 text-lg">{qr.tipo === 'propietario' ? `Torre ${qr.apartamento_torre} · Apto ${qr.apartamento_numero}` : qr.visitante_nombre}</p>
                    <p className="text-xs text-gray-400 mt-0.5 capitalize">QR de {qr.tipo}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100"><QRImage codigo={qr.codigo} size={200} /></div>
                {vencido ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700"><Clock size={11} />Vencido</span>
                    : qr.activo ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700"><BadgeCheck size={11} />Activo</span>
                        : <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-500">Inactivo</span>}
                <button onClick={() => {
                    const canvas = document.querySelector('canvas') as HTMLCanvasElement
                    if (canvas) { const a = document.createElement('a'); a.download = `qr-${qr.tipo === 'propietario' ? `T${qr.apartamento_torre}-${qr.apartamento_numero}` : qr.visitante_nombre}.png`; a.href = canvas.toDataURL(); a.click() }
                }} className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                    <Download size={15} /> Descargar QR
                </button>
            </div>
        </div>
    )
}
