'use client'

import { useState, useEffect, useTransition } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarVehiculo, eliminarVehiculo, getVehiculos, type VehiculoPayload } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2,
    Eye, SlidersHorizontal, X, AlertTriangle, Filter
} from 'lucide-react'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8']
const TIPOS = ['carro', 'moto', 'bicicleta']

// Colores por tipo (fondo tarjeta, badge, icono)
const TIPO_CONFIG: Record<string, { badge: string; icon: string; cardAccent: string; dot: string }> = {
    carro: {
        badge: 'bg-blue-100 text-blue-700 border-blue-200',
        icon: 'text-blue-600',
        cardAccent: 'border-t-blue-400',
        dot: 'bg-blue-400',
    },
    moto: {
        badge: 'bg-amber-100 text-amber-700 border-amber-200',
        icon: 'text-amber-500',
        cardAccent: 'border-t-amber-400',
        dot: 'bg-amber-400',
    },
    bicicleta: {
        badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        icon: 'text-emerald-600',
        cardAccent: 'border-t-emerald-400',
        dot: 'bg-emerald-400',
    },
}

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400
  bg-white placeholder:text-gray-300 text-gray-900 transition-all`
const labelClass = 'block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5'

// ── Parser apartamento ─────────────────────────────────────────
function parsearApto(txt: string): { torre: string; numero: string } | null {
    const s = txt.trim().replace(/\s/g, '')
    const guion = s.match(/^(\d+)-(\d+)$/)
    if (guion) return { torre: guion[1], numero: guion[2] }
    const directo = s.match(/^(\d)(\d{2,3})$/)
    if (directo) return { torre: directo[1], numero: directo[2] }
    return null
}

function labelApto(torre: string, numero: string) {
    return `T${torre} · ${numero}`
}

type Vehiculo = {
    id: string; torre: string; numero: string; placa: string
    descripcion: string | null; tipo_vehiculo: string; relacion: string; activo: boolean
}

// ── Ícono del tipo ─────────────────────────────────────────────
function TipoIcon({ tipo, size = 18, className = '' }: { tipo: string; size?: number; className?: string }) {
    const cfg = TIPO_CONFIG[tipo]
    if (tipo === 'carro') return <Car size={size} className={`${cfg?.icon} ${className}`} />
    return <Bike size={size} className={`${cfg?.icon} ${className}`} />
}

// ── Tarjeta de vehículo ────────────────────────────────────────
function VehiculoCard({ v, isAdmin, onEdit, onDelete }: {
    v: Vehiculo; isAdmin: boolean
    onEdit: (v: Vehiculo) => void
    onDelete: (v: Vehiculo) => void
}) {
    const cfg = TIPO_CONFIG[v.tipo_vehiculo] || TIPO_CONFIG.carro

    return (
        <div className={`
            group bg-white rounded-2xl border border-gray-100 border-t-4 ${cfg.cardAccent}
            shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5
            flex flex-col overflow-hidden
        `}>
            {/* Cabecera tarjeta */}
            <div className="p-4 flex items-start justify-between gap-2">
                {/* Ícono tipo */}
                <div className={`
                    w-11 h-11 rounded-xl flex items-center justify-center shrink-0
                    ${v.tipo_vehiculo === 'carro' ? 'bg-blue-50' : v.tipo_vehiculo === 'moto' ? 'bg-amber-50' : 'bg-emerald-50'}
                `}>
                    <TipoIcon tipo={v.tipo_vehiculo} size={22} />
                </div>

                {/* Acciones admin */}
                {isAdmin && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => onEdit(v)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="Editar">
                            <Pencil size={14} />
                        </button>
                        <button onClick={() => onDelete(v)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                            title="Eliminar">
                            <Trash2 size={14} />
                        </button>
                    </div>
                )}
            </div>

            {/* Placa — protagonista */}
            <div className="px-4 pb-2">
                <span className="text-2xl font-black tracking-widest text-gray-900 font-mono leading-none">
                    {v.placa}
                </span>
            </div>

            {/* Info */}
            <div className="px-4 pb-4 flex flex-col gap-2 flex-1">
                {/* Apto */}
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Apto</span>
                    <span className="text-sm font-bold text-gray-700 font-mono">{labelApto(v.torre, v.numero)}</span>
                </div>

                {/* Descripción */}
                {v.descripcion && (
                    <p className="text-xs text-gray-400 leading-relaxed line-clamp-2">{v.descripcion}</p>
                )}

                {/* Badges */}
                <div className="flex items-center gap-2 flex-wrap mt-auto pt-1">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold capitalize ${cfg.badge}`}>
                        <TipoIcon tipo={v.tipo_vehiculo} size={11} />
                        {v.tipo_vehiculo}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize border
                        ${v.relacion === 'propietario'
                            ? 'bg-gray-100 text-gray-600 border-gray-200'
                            : 'bg-violet-50 text-violet-700 border-violet-200'}`}>
                        {v.relacion}
                    </span>
                </div>
            </div>

            {/* Acciones móvil (siempre visibles en touch) */}
            {isAdmin && (
                <div className="border-t border-gray-100 flex sm:hidden">
                    <button onClick={() => onEdit(v)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                        <Pencil size={13} /> Editar
                    </button>
                    <div className="w-px bg-gray-100" />
                    <button onClick={() => onDelete(v)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-500 hover:text-red-500 hover:bg-red-50 transition-colors">
                        <Trash2 size={13} /> Eliminar
                    </button>
                </div>
            )}
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function VehiculosPage() {
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilListo, setPerfilListo] = useState(false)
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([])
    const [isPending, startTransition] = useTransition()

    // Filtros
    const [busquedaApto, setBusquedaApto] = useState('')
    const [filtroTipo, setFiltroTipo] = useState('todos')
    const [filtroRelacion, setFiltroRelacion] = useState('todos')
    const [filtroPlaca, setFiltroPlaca] = useState('')
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)

    // Modal
    const [modalOpen, setModalOpen] = useState(false)
    const [editando, setEditando] = useState<Vehiculo | null>(null)
    const [confirmEliminar, setConfirmEliminar] = useState<Vehiculo | null>(null)

    // Form
    const [form, setForm] = useState<Omit<VehiculoPayload, 'id'>>({
        torre: '', numero: '', placa: '', descripcion: '', tipo_vehiculo: 'carro', relacion: 'propietario'
    })
    const [busquedaAptoForm, setBusquedaAptoForm] = useState('')
    const [aptoError, setAptoError] = useState('')
    const [guardando, setGuardando] = useState(false)

    const supabase = createClient()

    // ── Cargar rol y vehículos ──────────────────────────────────
    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (!session?.user) { setPerfilListo(true); return }
            supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
                .then(({ data }) => { setIsAdmin(data?.rol === 'admin'); setPerfilListo(true) })
        })
        buscar()

        const ch = supabase.channel('vehiculos_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'vehiculos_residentes' }, buscar)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [])

    // ── Buscar con filtros ─────────────────────────────────────
    const buscar = () => {
        const parsed = parsearApto(busquedaApto)
        startTransition(async () => {
            const data = await getVehiculos({
                torre: parsed?.torre,
                numero: parsed?.numero,
                tipo: filtroTipo,
                relacion: filtroRelacion,
                placa: filtroPlaca,
            })
            setVehiculos(data as Vehiculo[])
        })
    }

    useEffect(() => { buscar() }, [filtroTipo, filtroRelacion])

    const limpiarFiltros = () => {
        setBusquedaApto('')
        setFiltroTipo('todos')
        setFiltroRelacion('todos')
        setFiltroPlaca('')
        setTimeout(buscar, 0)
    }

    const hayFiltros = busquedaApto || filtroTipo !== 'todos' || filtroRelacion !== 'todos' || filtroPlaca

    // ── Modal nuevo ────────────────────────────────────────────
    const abrirNuevo = () => {
        setEditando(null)
        setBusquedaAptoForm('')
        setAptoError('')
        setForm({ torre: '', numero: '', placa: '', descripcion: '', tipo_vehiculo: 'carro', relacion: 'propietario' })
        setModalOpen(true)
    }

    // ── Modal editar ───────────────────────────────────────────
    const abrirEditar = (v: Vehiculo) => {
        setEditando(v)
        setBusquedaAptoForm(`${v.torre}${v.numero}`)
        setAptoError('')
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
        if (!apto) return
        if (!form.placa.trim()) return
        setGuardando(true)
        try {
            await guardarVehiculo({ ...form, torre: apto.torre, numero: apto.numero, id: editando?.id })
            setModalOpen(false)
            buscar()
        } catch (err: any) { alert(err.message) }
        finally { setGuardando(false) }
    }

    const handleEliminar = async () => {
        if (!confirmEliminar) return
        try {
            await eliminarVehiculo(confirmEliminar.id)
            setConfirmEliminar(null)
            buscar()
        } catch (err: any) { alert(err.message) }
    }

    // Resumen
    const resumen = {
        total: vehiculos.length,
        carros: vehiculos.filter(v => v.tipo_vehiculo === 'carro').length,
        motos: vehiculos.filter(v => v.tipo_vehiculo === 'moto').length,
        bicis: vehiculos.filter(v => v.tipo_vehiculo === 'bicicleta').length,
    }

    // ══ RENDER ═════════════════════════════════════════════════
    return (
        <div className="min-h-dvh bg-slate-50">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Vehículos de residentes" />

                <main className="p-3 sm:p-5 lg:p-8 space-y-5 fade-in">

                    {/* ── HEADER ─────────────────────────────────────────── */}
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                                Vehículos
                            </h1>
                            <p className="text-sm text-gray-400 mt-0.5">
                                {isAdmin ? 'Gestiona los vehículos por apartamento' : 'Consulta los vehículos registrados'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {perfilListo && !isAdmin && (
                                <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold text-gray-500">
                                    <Eye size={12} /> Solo lectura
                                </span>
                            )}
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all shadow-sm">
                                    <Plus size={16} />
                                    <span className="hidden sm:inline">Registrar vehículo</span>
                                    <span className="sm:hidden">Nuevo</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* ── STATS ──────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                            { label: 'Total', value: resumen.total, color: 'text-gray-800', bg: 'bg-white', border: 'border-gray-200', sub: 'vehículos' },
                            { label: 'Carros', value: resumen.carros, color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-100', sub: 'registrados' },
                            { label: 'Motos', value: resumen.motos, color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-100', sub: 'registradas' },
                            { label: 'Bicicletas', value: resumen.bicis, color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-100', sub: 'registradas' },
                        ].map(({ label, value, color, bg, border, sub }) => (
                            <div key={label} className={`${bg} rounded-2xl border ${border} p-4`}>
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">{label}</p>
                                <p className={`text-3xl font-black ${color} leading-none`}>{value}</p>
                                <p className="text-xs text-gray-400 mt-1">{sub}</p>
                            </div>
                        ))}
                    </div>

                    {/* ── BARRA DE BÚSQUEDA ──────────────────────────────── */}
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

                        {/* Búsqueda principal */}
                        <div className="flex items-center gap-2 p-3 border-b border-gray-100">
                            <div className="flex-1 flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2">
                                <Search size={15} className="text-gray-400 shrink-0" />
                                <input
                                    value={filtroPlaca}
                                    onChange={e => setFiltroPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && buscar()}
                                    placeholder="Buscar por placa…"
                                    className="flex-1 bg-transparent text-sm text-gray-800 placeholder:text-gray-300 focus:outline-none uppercase font-mono font-semibold"
                                />
                                {filtroPlaca && (
                                    <button onClick={() => { setFiltroPlaca(''); setTimeout(buscar, 0) }}>
                                        <X size={13} className="text-gray-400" />
                                    </button>
                                )}
                            </div>
                            <button onClick={() => setFiltrosAbiertos(v => !v)}
                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-all ${filtrosAbiertos || hayFiltros
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'}`}>
                                <Filter size={14} />
                                <span className="hidden sm:inline">Filtros</span>
                                {hayFiltros && (
                                    <span className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center">
                                        {[busquedaApto, filtroTipo !== 'todos', filtroRelacion !== 'todos', filtroPlaca].filter(Boolean).length}
                                    </span>
                                )}
                            </button>
                            <button onClick={buscar}
                                className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all">
                                Buscar
                            </button>
                        </div>

                        {/* Panel filtros expandible */}
                        {filtrosAbiertos && (
                            <div className="p-4 bg-slate-50 border-b border-gray-100">
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className={labelClass}>Apartamento</label>
                                        <div className="flex gap-2">
                                            <input
                                                value={busquedaApto}
                                                onChange={e => setBusquedaApto(e.target.value)}
                                                onKeyDown={e => e.key === 'Enter' && buscar()}
                                                placeholder="5101 ó 5-101"
                                                className={inputClass}
                                            />
                                            {busquedaApto && (
                                                <button onClick={() => { setBusquedaApto(''); setTimeout(buscar, 0) }}
                                                    className="px-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-gray-700 bg-white transition-colors">
                                                    <X size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tipo</label>
                                        <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className={inputClass}>
                                            <option value="todos">Todos</option>
                                            {TIPOS.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className={labelClass}>Relación</label>
                                        <select value={filtroRelacion} onChange={e => setFiltroRelacion(e.target.value)} className={inputClass}>
                                            <option value="todos">Todas</option>
                                            <option value="propietario">Propietario</option>
                                            <option value="arrendatario">Arrendatario</option>
                                        </select>
                                    </div>
                                </div>
                                {hayFiltros && (
                                    <button onClick={limpiarFiltros}
                                        className="mt-3 text-xs text-gray-400 hover:text-red-500 flex items-center gap-1 transition-colors">
                                        <X size={12} /> Limpiar todos los filtros
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Contador y estado */}
                        <div className="px-4 py-2.5 flex items-center justify-between">
                            <p className="text-xs font-semibold text-gray-400">
                                {isPending ? (
                                    <span className="animate-pulse">Buscando…</span>
                                ) : vehiculos.length === 0
                                    ? 'Sin resultados'
                                    : `${vehiculos.length} vehículo${vehiculos.length !== 1 ? 's' : ''} encontrado${vehiculos.length !== 1 ? 's' : ''}`}
                            </p>
                            {hayFiltros && !isPending && (
                                <button onClick={limpiarFiltros} className="text-xs text-blue-500 hover:text-blue-700 font-medium transition-colors">
                                    Ver todos
                                </button>
                            )}
                        </div>
                    </div>

                    {/* ── GRILLA DE TARJETAS ─────────────────────────────── */}
                    {vehiculos.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {vehiculos.map(v => (
                                <VehiculoCard
                                    key={v.id}
                                    v={v}
                                    isAdmin={isAdmin}
                                    onEdit={abrirEditar}
                                    onDelete={setConfirmEliminar}
                                />
                            ))}
                        </div>
                    )}

                    {/* Estado vacío */}
                    {vehiculos.length === 0 && !isPending && (
                        <div className="bg-white rounded-2xl border border-gray-100 py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-4">
                                <Car size={32} strokeWidth={1.2} className="text-gray-300" />
                            </div>
                            <p className="font-bold text-gray-600 mb-1">
                                {hayFiltros ? 'Sin resultados para esa búsqueda' : 'Aún no hay vehículos registrados'}
                            </p>
                            <p className="text-sm text-gray-400 mb-5">
                                {hayFiltros ? 'Prueba cambiando los filtros' : 'Registra el primer vehículo de un residente'}
                            </p>
                            {hayFiltros && (
                                <button onClick={limpiarFiltros}
                                    className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors mb-3">
                                    Limpiar filtros
                                </button>
                            )}
                            {isAdmin && !hayFiltros && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all">
                                    <Plus size={16} /> Registrar vehículo
                                </button>
                            )}
                        </div>
                    )}

                </main>
            </div>

            {/* ── MODAL CRUD ─────────────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-bold">
                            {editando ? 'Editar vehículo' : 'Registrar vehículo'}
                        </DialogTitle>
                        {editando && (
                            <p className="text-xs text-gray-400 mt-0.5 font-mono">
                                {labelApto(editando.torre, editando.numero)} · {editando.placa}
                            </p>
                        )}
                    </DialogHeader>

                    <form onSubmit={handleGuardar} className="px-5 py-5 space-y-4">

                        {/* Tipo — primero, con botones grandes */}
                        <div>
                            <label className={labelClass}>Tipo de vehículo <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'carro', label: 'Carro', icon: <Car size={20} /> },
                                    { value: 'moto', label: 'Moto', icon: <Bike size={20} /> },
                                    { value: 'bicicleta', label: 'Bici', icon: <Bike size={18} /> },
                                ].map(({ value, label, icon }) => (
                                    <button key={value} type="button"
                                        onClick={() => setForm(f => ({ ...f, tipo_vehiculo: value }))}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 text-xs font-bold transition-all ${form.tipo_vehiculo === value
                                            ? value === 'carro' ? 'border-blue-400 bg-blue-50 text-blue-700'
                                                : value === 'moto' ? 'border-amber-400 bg-amber-50 text-amber-700'
                                                    : 'border-emerald-400 bg-emerald-50 text-emerald-700'
                                            : 'border-gray-200 text-gray-400 hover:border-gray-300'
                                            }`}>
                                        {icon}
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Placa */}
                        <div>
                            <label className={labelClass}>Placa <span className="text-red-400">*</span></label>
                            <input
                                value={form.placa}
                                onChange={e => setForm(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                placeholder="ABC-123"
                                required
                                className={`${inputClass} uppercase font-black tracking-widest text-lg text-center`}
                            />
                        </div>

                        {/* Apartamento */}
                        <div>
                            <label className={labelClass}>Apartamento <span className="text-red-400">*</span></label>
                            <div className="flex gap-2">
                                <input
                                    value={busquedaAptoForm}
                                    onChange={e => { setBusquedaAptoForm(e.target.value); setAptoError(''); setForm(f => ({ ...f, torre: '', numero: '' })) }}
                                    onBlur={resolverApto}
                                    placeholder="5101 ó 5-101"
                                    className={`${inputClass} flex-1`}
                                    required
                                />
                                {form.torre && form.numero && (
                                    <div className="flex items-center px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 shrink-0">
                                        <span className="text-xs font-black text-emerald-700 font-mono">T{form.torre}·{form.numero}</span>
                                    </div>
                                )}
                            </div>
                            {aptoError
                                ? <p className="text-xs text-red-500 mt-1">{aptoError}</p>
                                : <p className="text-xs text-gray-400 mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>
                            }
                        </div>

                        {/* Relación */}
                        <div>
                            <label className={labelClass}>Relación con el apto <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { value: 'propietario', label: 'Propietario' },
                                    { value: 'arrendatario', label: 'Arrendatario' },
                                ].map(({ value, label }) => (
                                    <button key={value} type="button"
                                        onClick={() => setForm(f => ({ ...f, relacion: value }))}
                                        className={`py-2.5 rounded-xl border-2 text-sm font-bold transition-all ${form.relacion === value
                                            ? 'border-gray-800 bg-gray-900 text-white'
                                            : 'border-gray-200 text-gray-500 hover:border-gray-300'
                                            }`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Descripción */}
                        <div>
                            <label className={labelClass}>
                                Descripción <span className="text-gray-300 font-normal normal-case tracking-normal">(opcional)</span>
                            </label>
                            <input
                                value={form.descripcion || ''}
                                onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                                placeholder="Color, marca, modelo…"
                                className={inputClass}
                            />
                        </div>

                        {/* Botones */}
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setModalOpen(false)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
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
                        <p className="text-sm text-gray-500 mb-1 font-mono font-bold">
                            {confirmEliminar?.placa}
                        </p>
                        <p className="text-xs text-gray-400 mb-6">
                            {confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · {confirmEliminar?.tipo_vehiculo}
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 active:scale-[0.97] transition-all">
                                Eliminar
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

        </div>
    )
}