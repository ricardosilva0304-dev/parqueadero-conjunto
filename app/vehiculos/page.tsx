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
        badge: 'bg-blue-100 dark:bg-blue-500/15 text-blue-700 border-blue-200 dark:border-blue-800/40',
        icon: 'text-blue-600',
        cardAccent: 'border-t-blue-400',
        dot: 'bg-blue-400',
    },
    moto: {
        badge: 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 border-amber-200 dark:border-amber-800/40',
        icon: 'text-amber-500',
        cardAccent: 'border-t-amber-400',
        dot: 'bg-amber-400',
    },
    bicicleta: {
        badge: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 border-emerald-200 dark:border-emerald-800/40',
        icon: 'text-emerald-600',
        cardAccent: 'border-t-emerald-400',
        dot: 'bg-emerald-400',
    },
}

const inputClass = `w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-neutral-700
  focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400
  bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100 transition-all`
const labelClass = 'block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-1.5'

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

// ── Tarjeta de vehículo — minimalista ─────────────────────────
function VehiculoCard({ v, isAdmin, onEdit, onDelete }: {
    v: Vehiculo; isAdmin: boolean
    onEdit: (v: Vehiculo) => void
    onDelete: (v: Vehiculo) => void
}) {
    return (
        <div className="group bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 hover:border-gray-200 dark:border-neutral-700 hover:shadow-sm transition-all duration-200 flex flex-col overflow-hidden">
            <div className="p-4 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                    {/* Placa — protagonista */}
                    <p className="text-xl font-black tracking-widest text-gray-900 dark:text-gray-100 font-mono leading-none truncate">
                        {v.placa}
                    </p>
                    {/* Apto */}
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5 font-medium">
                        <span className="font-bold text-gray-600 dark:text-gray-400">Apto</span> {labelApto(v.torre, v.numero)}
                    </p>
                    {/* Descripción */}
                    {v.descripcion && (
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 leading-relaxed line-clamp-1">{v.descripcion}</p>
                    )}
                </div>

                {/* Acciones admin */}
                {isAdmin && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button onClick={() => onEdit(v)}
                            className="p-1.5 rounded-lg text-gray-300 dark:text-gray-600 hover:text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:bg-neutral-800 transition-colors"
                            title="Editar">
                            <Pencil size={13} />
                        </button>
                        <button onClick={() => onDelete(v)}
                            className="p-1.5 rounded-lg text-gray-300 dark:text-gray-600 hover:text-red-500 hover:bg-red-50 dark:bg-red-500/10 transition-colors"
                            title="Eliminar">
                            <Trash2 size={13} />
                        </button>
                    </div>
                )}
            </div>

            {/* Badges */}
            <div className="px-4 pb-4 flex items-center gap-1.5 flex-wrap">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize
                    ${v.tipo_vehiculo === 'carro' ? 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-400' : v.tipo_vehiculo === 'moto' ? 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-400' : 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-400'}`}>
                    <TipoIcon tipo={v.tipo_vehiculo} size={10} />
                    {v.tipo_vehiculo}
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize
                    ${v.relacion === 'propietario'
                        ? 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400'
                        : 'bg-violet-50 dark:bg-violet-500/10 text-violet-600'}`}>
                    {v.relacion}
                </span>
            </div>

            {/* Acciones móvil */}
            {isAdmin && (
                <div className="border-t border-gray-100 dark:border-neutral-800 flex sm:hidden">
                    <button onClick={() => onEdit(v)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                        <Pencil size={12} /> Editar
                    </button>
                    <div className="w-px bg-gray-100 dark:bg-neutral-800" />
                    <button onClick={() => onDelete(v)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:bg-red-500/10 transition-colors">
                        <Trash2 size={12} /> Eliminar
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
    const [filtroTipo, setFiltroTipo] = useState('carro')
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

    const hayFiltros = busquedaApto || filtroTipo !== 'carro' || filtroRelacion !== 'todos' || filtroPlaca
    const limpiarFiltros = () => {
        setBusquedaApto('')
        setFiltroTipo('carro')
        setFiltroRelacion('todos')
        setFiltroPlaca('')
        setTimeout(buscar, 0)
    }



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
                            <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 tracking-tight">
                                Vehículos
                            </h1>
                            <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">
                                {isAdmin ? 'Gestiona los vehículos por apartamento' : 'Consulta los vehículos registrados'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {perfilListo && !isAdmin && (
                                <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-neutral-800 text-xs font-semibold text-gray-500 dark:text-gray-400">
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
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                        {[
                            { label: 'Total', value: resumen.total, sub: 'vehículos' },
                            { label: 'Carros', value: resumen.carros, sub: 'registrados' },
                            { label: 'Motos', value: resumen.motos, sub: 'registradas' },
                            { label: 'Bicicletas', value: resumen.bicis, sub: 'registradas' },
                        ].map(({ label, value, sub }) => (
                            <div key={label} className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-3 sm:p-4 min-w-0">
                                <p className="text-[10px] sm:text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide sm:tracking-wider mb-1 truncate">{label}</p>
                                <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-gray-100 leading-none">{value}</p>
                                <p className="text-[11px] sm:text-xs text-gray-400 dark:text-gray-500 mt-1 truncate">{sub}</p>
                            </div>
                        ))}
                    </div>

                    {/* ── FILTROS DE TIPO (botones pill) + BÚSQUEDA ──────── */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">

                        {/* Botones de tipo */}
                        <div className="flex items-center gap-2 flex-wrap">
                            {[
                                { key: 'carro', label: '🚗 Carros', icon: null },
                                { key: 'moto', label: '🏍️ Motos', icon: null },
                                { key: 'bicicleta', label: '🚲 Bicicletas', icon: null },
                            ].map(({ key, label }) => (
                                <button
                                    key={key}
                                    onClick={() => setFiltroTipo(key)}
                                    className={`px-4 py-2 rounded-xl text-sm font-bold transition-all border
                                        ${filtroTipo === key
                                            ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                                            : 'bg-white dark:bg-neutral-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-neutral-700 hover:border-gray-300 dark:border-neutral-600 hover:bg-gray-50 dark:bg-neutral-800/60'}`}>
                                    {label}
                                </button>
                            ))}
                        </div>

                        {/* Búsqueda por placa */}
                        <div className="flex items-center gap-2 sm:ml-auto w-full sm:w-auto">
                            <div className="flex items-center gap-2 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-xl px-3 py-2 hover:border-gray-300 dark:border-neutral-600 transition-colors flex-1 min-w-0 sm:flex-initial">
                                <Search size={14} className="text-gray-400 dark:text-gray-500 shrink-0" />
                                <input
                                    value={filtroPlaca}
                                    onChange={e => setFiltroPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && buscar()}
                                    placeholder="Buscar por placa…"
                                    className="w-full sm:w-40 min-w-0 bg-transparent text-sm text-gray-800 dark:text-gray-200 placeholder:text-gray-300 dark:text-gray-600 focus:outline-none uppercase font-mono font-semibold"
                                />
                                {filtroPlaca && (
                                    <button onClick={() => { setFiltroPlaca(''); setTimeout(buscar, 0) }}>
                                        <X size={13} className="text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 transition-colors" />
                                    </button>
                                )}
                            </div>

                            {/* Filtros avanzados (apto + relación) */}
                            <button onClick={() => setFiltrosAbiertos(v => !v)}
                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-all shrink-0
                                    ${filtrosAbiertos || busquedaApto || filtroRelacion !== 'todos'
                                        ? 'bg-gray-900 text-white border-gray-900'
                                        : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:border-neutral-600 hover:bg-gray-50 dark:bg-neutral-800/60'}`}>
                                <Filter size={14} />
                                <span className="hidden sm:inline">Más filtros</span>
                            </button>

                            <button onClick={buscar}
                                className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all shrink-0">
                                Buscar
                            </button>
                        </div>
                    </div>

                    {/* Panel filtros expandibles */}
                    {filtrosAbiertos && (
                        <div className="bg-white dark:bg-neutral-900 border border-gray-100 dark:border-neutral-800 rounded-2xl p-4">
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
                                                className="px-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 bg-white dark:bg-neutral-900 transition-colors">
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>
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
                            {(busquedaApto || filtroRelacion !== 'todos') && (
                                <button onClick={limpiarFiltros}
                                    className="mt-3 text-xs text-gray-400 dark:text-gray-500 hover:text-red-500 flex items-center gap-1 transition-colors">
                                    <X size={12} /> Limpiar filtros
                                </button>
                            )}
                        </div>
                    )}

                    {/* Contador */}
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-gray-400 dark:text-gray-500">
                            {isPending
                                ? <span className="animate-pulse">Buscando…</span>
                                : vehiculos.length === 0
                                    ? 'Sin resultados'
                                    : `${vehiculos.length} vehículo${vehiculos.length !== 1 ? 's' : ''} encontrado${vehiculos.length !== 1 ? 's' : ''}`}
                        </p>
                    </div>

                    {/* ── GRILLA DE TARJETAS ─────────────────────────────── */}
                    {vehiculos.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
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
                        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-gray-50 dark:bg-neutral-800/60 flex items-center justify-center mb-4">
                                <Car size={32} strokeWidth={1.2} className="text-gray-300 dark:text-gray-600" />
                            </div>
                            <p className="font-bold text-gray-600 dark:text-gray-400 mb-1">Sin resultados</p>
                            <p className="text-sm text-gray-400 dark:text-gray-500 mb-5">Prueba cambiando el tipo o la búsqueda</p>
                            <button onClick={limpiarFiltros}
                                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors mb-3">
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

            {/* ── MODAL CRUD ─────────────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 dark:border-neutral-800 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100 dark:border-neutral-800">
                        <DialogTitle className="text-base font-bold">
                            {editando ? 'Editar vehículo' : 'Registrar vehículo'}
                        </DialogTitle>
                        {editando && (
                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 font-mono">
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
                                            ? value === 'carro' ? 'border-blue-400 bg-blue-50 dark:bg-blue-500/10 text-blue-700'
                                                : value === 'moto' ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10 text-amber-700'
                                                    : 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700'
                                            : 'border-gray-200 dark:border-neutral-700 text-gray-400 dark:text-gray-500 hover:border-gray-300 dark:border-neutral-600'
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
                                    <div className="flex items-center px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/40 shrink-0">
                                        <span className="text-xs font-black text-emerald-700 font-mono">T{form.torre}·{form.numero}</span>
                                    </div>
                                )}
                            </div>
                            {aptoError
                                ? <p className="text-xs text-red-500 mt-1">{aptoError}</p>
                                : <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>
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
                                            : 'border-gray-200 dark:border-neutral-700 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:border-neutral-600'
                                            }`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Descripción */}
                        <div>
                            <label className={labelClass}>
                                Descripción <span className="text-gray-300 dark:text-gray-600 font-normal normal-case tracking-normal">(opcional)</span>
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
                                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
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
                <DialogContent className="sm:max-w-sm rounded-2xl border-gray-100 dark:border-neutral-800 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <div className="px-6 py-6 text-center">
                        <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                            <AlertTriangle size={22} className="text-red-500" />
                        </div>
                        <h3 className="font-bold text-gray-900 dark:text-gray-100 mb-1">¿Eliminar vehículo?</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1 font-mono font-bold">
                            {confirmEliminar?.placa}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mb-6">
                            {confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · {confirmEliminar?.tipo_vehiculo}
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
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