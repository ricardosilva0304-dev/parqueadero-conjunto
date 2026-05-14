'use client'

import { useState, useEffect, useTransition } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarVehiculo, eliminarVehiculo, getVehiculos, type VehiculoPayload } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
    Car, Bike, Search, Plus, Pencil, Trash2,
    Eye, Lock, SlidersHorizontal, X, AlertTriangle
} from 'lucide-react'

// ── Constantes ────────────────────────────────────────────────
const TORRES = ['5', '6', '7', '8']
const TIPOS = ['carro', 'moto', 'bicicleta']

const TIPO_ICON: Record<string, React.ReactNode> = {
    carro: <Car size={13} />,
    moto: <Bike size={13} />,
    bicicleta: <Bike size={11} />,
}
const TIPO_COLOR: Record<string, string> = {
    carro: 'bg-blue-50 text-blue-700 border-blue-200',
    moto: 'bg-amber-50 text-amber-700 border-amber-200',
    bicicleta: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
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

// ── Nombre del apto ────────────────────────────────────────────
function labelApto(torre: string, numero: string) {
    return `T${torre}-${numero}`
}

type Vehiculo = {
    id: string; torre: string; numero: string; placa: string
    descripcion: string | null; tipo_vehiculo: string; relacion: string; activo: boolean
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
    const [filtrosVisibles, setFiltrosVisibles] = useState(false)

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

    // ── Abrir modal nuevo ──────────────────────────────────────
    const abrirNuevo = () => {
        setEditando(null)
        setBusquedaAptoForm('')
        setAptoError('')
        setForm({ torre: '', numero: '', placa: '', descripcion: '', tipo_vehiculo: 'carro', relacion: 'propietario' })
        setModalOpen(true)
    }

    // ── Abrir modal editar ─────────────────────────────────────
    const abrirEditar = (v: Vehiculo) => {
        setEditando(v)
        setBusquedaAptoForm(`${v.torre}${v.numero}`)
        setAptoError('')
        setForm({ torre: v.torre, numero: v.numero, placa: v.placa, descripcion: v.descripcion || '', tipo_vehiculo: v.tipo_vehiculo, relacion: v.relacion })
        setModalOpen(true)
    }

    // ── Resolver apto en el form ───────────────────────────────
    // Retorna { torre, numero } si es válido, null si no
    const resolverApto = (): { torre: string; numero: string } | null => {
        const parsed = parsearApto(busquedaAptoForm)
        if (!parsed) { setAptoError('Formato inválido. Usa 5101 o 5-101'); return null }
        if (!TORRES.includes(parsed.torre)) { setAptoError(`Torre "${parsed.torre}" no existe`); return null }
        setForm(f => ({ ...f, torre: parsed.torre, numero: parsed.numero }))
        setAptoError('')
        return parsed
    }

    // ── Guardar ────────────────────────────────────────────────
    const handleGuardar = async (e: React.FormEvent) => {
        e.preventDefault()
        // Resolver el apto y usar el valor retornado directamente,
        // sin depender del estado (que aún no se actualizó por ser asíncrono)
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

    // ── Eliminar ───────────────────────────────────────────────
    const handleEliminar = async () => {
        if (!confirmEliminar) return
        try {
            await eliminarVehiculo(confirmEliminar.id)
            setConfirmEliminar(null)
            buscar()
        } catch (err: any) { alert(err.message) }
    }

    // ── Resumen por tipo ───────────────────────────────────────
    const resumen = {
        total: vehiculos.length,
        carros: vehiculos.filter(v => v.tipo_vehiculo === 'carro').length,
        motos: vehiculos.filter(v => v.tipo_vehiculo === 'moto').length,
        bicis: vehiculos.filter(v => v.tipo_vehiculo === 'bicicleta').length,
    }

    // ══ RENDER ═════════════════════════════════════════════════
    return (
        <div className="flex min-h-dvh bg-[#f5f5f5] overflow-x-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden w-full lg:ml-60 lg:w-[calc(100%-240px)]">
                <TopBar titulo="Vehículos de residentes" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-5 fade-in">

                    {/* Header */}
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Vehículos de residentes</h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                                {isAdmin ? 'Registra y gestiona los vehículos por apartamento' : 'Consulta los vehículos registrados'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {perfilListo && !isAdmin && (
                                <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 text-xs font-medium text-gray-500">
                                    <Eye size={11} /> Solo lectura
                                </span>
                            )}
                            <button onClick={() => setFiltrosVisibles(v => !v)}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors sm:hidden">
                                <SlidersHorizontal size={14} />
                            </button>
                            {isAdmin && (
                                <button onClick={abrirNuevo}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
                                    <Plus size={15} /> <span className="hidden sm:inline">Registrar</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                        {[
                            { label: 'Total', value: resumen.total, color: 'text-gray-500' },
                            { label: 'Carros', value: resumen.carros, color: 'text-blue-500' },
                            { label: 'Motos', value: resumen.motos, color: 'text-amber-500' },
                            { label: 'Bicicletas', value: resumen.bicis, color: 'text-emerald-500' },
                        ].map(({ label, value, color }) => (
                            <div key={label} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                                <p className="text-xs text-gray-400 font-medium mb-1 truncate">{label}</p>
                                <p className={`text-xl sm:text-2xl font-bold ${color}`}>{value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Filtros */}
                    <div className={`bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-5 ${filtrosVisibles ? 'block' : 'hidden sm:block'}`}>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {/* Buscador apto */}
                            <div className="col-span-2 sm:col-span-1">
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
                                            className="px-2.5 py-2 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-700 transition-colors">
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                            {/* Tipo */}
                            <div>
                                <label className={labelClass}>Tipo</label>
                                <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className={inputClass}>
                                    <option value="todos">Todos</option>
                                    {TIPOS.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                                </select>
                            </div>
                            {/* Relación */}
                            <div>
                                <label className={labelClass}>Relación</label>
                                <select value={filtroRelacion} onChange={e => setFiltroRelacion(e.target.value)} className={inputClass}>
                                    <option value="todos">Todas</option>
                                    <option value="propietario">Propietario</option>
                                    <option value="arrendatario">Arrendatario</option>
                                </select>
                            </div>
                            {/* Placa */}
                            <div>
                                <label className={labelClass}>Placa</label>
                                <input value={filtroPlaca} onChange={e => setFiltroPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && buscar()}
                                    placeholder="ABC123" className={`${inputClass} uppercase`} />
                            </div>
                        </div>

                        <div className="flex gap-2 mt-3">
                            <button onClick={buscar} disabled={isPending}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                <Search size={14} />
                                {isPending ? 'Buscando...' : 'Buscar'}
                            </button>
                            <button onClick={() => setFiltrosVisibles(false)} className="sm:hidden ml-auto px-3 text-gray-400 hover:text-gray-700">
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Lista de vehículos */}
                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                            <p className="text-sm font-semibold text-gray-700">
                                {vehiculos.length === 0
                                    ? 'Sin vehículos registrados'
                                    : `${vehiculos.length} vehículo${vehiculos.length !== 1 ? 's' : ''}`}
                            </p>
                            {isPending && <span className="text-xs text-gray-400 animate-pulse">Actualizando…</span>}
                        </div>

                        {vehiculos.length > 0 && (
                            <>
                                {/* Tabla — desktop */}
                                <div className="hidden sm:block overflow-x-auto">
                                    <table className="w-full text-sm min-w-[600px]">
                                        <thead>
                                            <tr className="bg-gray-50 border-b border-gray-100">
                                                {['Apto', 'Placa', 'Tipo', 'Descripción', 'Relación', isAdmin ? 'Acciones' : ''].filter(Boolean).map(h => (
                                                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {vehiculos.map(v => (
                                                <tr key={v.id} className="hover:bg-gray-50/50 transition-colors">
                                                    <td className="px-4 py-3">
                                                        <span className="font-bold text-gray-900 font-mono text-sm">
                                                            {labelApto(v.torre, v.numero)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className="font-black text-gray-900 tracking-wider">{v.placa}</span>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold capitalize ${TIPO_COLOR[v.tipo_vehiculo] || 'bg-gray-100 text-gray-600'}`}>
                                                            {TIPO_ICON[v.tipo_vehiculo]}
                                                            {v.tipo_vehiculo}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-500 text-xs max-w-[160px] truncate">
                                                        {v.descripcion || <span className="text-gray-300">—</span>}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize
                              ${v.relacion === 'propietario' ? 'bg-gray-100 text-gray-600' : 'bg-purple-50 text-purple-700'}`}>
                                                            {v.relacion}
                                                        </span>
                                                    </td>
                                                    {isAdmin && (
                                                        <td className="px-4 py-3">
                                                            <div className="flex items-center gap-1">
                                                                <button onClick={() => abrirEditar(v)}
                                                                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
                                                                    <Pencil size={14} />
                                                                </button>
                                                                <button onClick={() => setConfirmEliminar(v)}
                                                                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Cards — móvil */}
                                <div className="sm:hidden divide-y divide-gray-50">
                                    {vehiculos.map(v => (
                                        <div key={v.id} className="px-4 py-3.5 flex items-center gap-3">
                                            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${TIPO_COLOR[v.tipo_vehiculo] || 'bg-gray-100'}`}>
                                                {TIPO_ICON[v.tipo_vehiculo]}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-black text-gray-900 tracking-wider text-sm">{v.placa}</span>
                                                    <span className="font-mono text-xs text-gray-400">{labelApto(v.torre, v.numero)}</span>
                                                </div>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-xs text-gray-400 capitalize">{v.tipo_vehiculo}</span>
                                                    {v.descripcion && <><span className="text-gray-300 text-xs">·</span><span className="text-xs text-gray-400 truncate">{v.descripcion}</span></>}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <span className={`hidden xs:inline px-2 py-0.5 rounded-md text-xs font-medium capitalize
                          ${v.relacion === 'propietario' ? 'bg-gray-100 text-gray-600' : 'bg-purple-50 text-purple-700'}`}>
                                                    {v.relacion}
                                                </span>
                                                {isAdmin && (
                                                    <>
                                                        <button onClick={() => abrirEditar(v)} className="p-2 text-gray-400 hover:text-gray-700 transition-colors">
                                                            <Pencil size={14} />
                                                        </button>
                                                        <button onClick={() => setConfirmEliminar(v)} className="p-2 text-gray-400 hover:text-red-500 transition-colors">
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                        {vehiculos.length === 0 && !isPending && (
                            <div className="flex flex-col items-center justify-center py-14 text-gray-300 px-4">
                                <Car size={40} strokeWidth={1} className="mb-3" />
                                <p className="text-sm text-gray-400 text-center">
                                    {busquedaApto || filtroTipo !== 'todos' || filtroPlaca
                                        ? 'No se encontraron vehículos con esos filtros'
                                        : 'Aún no hay vehículos registrados'}
                                </p>
                                {isAdmin && !busquedaApto && (
                                    <button onClick={abrirNuevo}
                                        className="mt-4 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
                                        <Plus size={15} /> Registrar primer vehículo
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                </main>
            </div>

            {/* ── MODAL CRUD ─────────────────────────────────────────── */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-semibold">
                            {editando ? 'Editar vehículo' : 'Registrar vehículo'}
                        </DialogTitle>
                        {editando && (
                            <p className="text-xs text-gray-400 mt-0.5">
                                {labelApto(editando.torre, editando.numero)} · {editando.placa}
                            </p>
                        )}
                    </DialogHeader>

                    <form onSubmit={handleGuardar} className="px-5 py-5 space-y-4">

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
                                    <div className="flex items-center px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 shrink-0">
                                        <span className="text-xs font-bold text-emerald-700">T{form.torre} · {form.numero}</span>
                                    </div>
                                )}
                            </div>
                            {aptoError && <p className="text-xs text-red-500 mt-1">{aptoError}</p>}
                            <p className="text-xs text-gray-400 mt-1">Torre + apto: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>
                        </div>

                        {/* Placa */}
                        <div>
                            <label className={labelClass}>Placa <span className="text-red-400">*</span></label>
                            <input
                                value={form.placa}
                                onChange={e => setForm(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                placeholder="ABC-123"
                                required
                                className={`${inputClass} uppercase font-bold tracking-wider`}
                            />
                        </div>

                        {/* Tipo y Relación */}
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Tipo <span className="text-red-400">*</span></label>
                                <select value={form.tipo_vehiculo} onChange={e => setForm(f => ({ ...f, tipo_vehiculo: e.target.value }))} className={inputClass}>
                                    <option value="carro">Carro</option>
                                    <option value="moto">Moto</option>
                                    <option value="bicicleta">Bicicleta</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Relación <span className="text-red-400">*</span></label>
                                <select value={form.relacion} onChange={e => setForm(f => ({ ...f, relacion: e.target.value }))} className={inputClass}>
                                    <option value="propietario">Propietario</option>
                                    <option value="arrendatario">Arrendatario</option>
                                </select>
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
                                placeholder="Color, marca, modelo..."
                                className={inputClass}
                            />
                        </div>

                        {/* Botones */}
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setModalOpen(false)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
                            <button type="submit" disabled={guardando}
                                className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Registrar'}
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
                        <h3 className="font-semibold text-gray-900 mb-1">¿Eliminar vehículo?</h3>
                        <p className="text-sm text-gray-500 mb-1">
                            Placa <span className="font-bold text-gray-800">{confirmEliminar?.placa}</span>
                        </p>
                        <p className="text-xs text-gray-400 mb-6">
                            {confirmEliminar && labelApto(confirmEliminar.torre, confirmEliminar.numero)} · {confirmEliminar?.tipo_vehiculo}
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmEliminar(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleEliminar}
                                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 active:scale-[0.98] transition-all">
                                Eliminar
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

        </div>
    )
}