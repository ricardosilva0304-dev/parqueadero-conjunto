'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarTarifas, crearVigilante, editarVigilante, eliminarVigilante } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Clock, ShieldCheck, UserPlus, Car, Pencil, Trash2, AlertTriangle } from 'lucide-react'
import { fmtFechaCol } from '@/lib/utils'

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200 dark:border-neutral-700
  focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 transition-colors`
const labelClass = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-1.5"

// Ahora apunta a la tabla vigilantes, no a perfiles
type Vigilante = { id: string; nombre: string; cedula: string; created_at: string }
type Config = { tarifa_carro: number; tarifa_moto: number }

export default function ConfiguracionPage() {
    const [config, setConfig] = useState<Config | null>(null)
    const [vigilantes, setVigilantes] = useState<Vigilante[]>([])
    const [editando, setEditando] = useState<Vigilante | null>(null)
    const [eliminando, setEliminando] = useState<Vigilante | null>(null)
    const [loadingEdit, setLoadingEdit] = useState(false)
    const [loadingDel, setLoadingDel] = useState(false)
    const [error, setError] = useState('')
    const [loadingCrear, setLoadingCrear] = useState(false)
    const [errorCrear, setErrorCrear] = useState('')
    const supabaseRef = useRef(createClient())
    const supabase = supabaseRef.current

    const cargarDatos = useCallback(async () => {
        const [{ data: cfg }, { data: vigs }] = await Promise.all([
            supabase.from('configuracion').select('*').single(),
            // ← Cambio clave: ahora lee de la tabla 'vigilantes'
            supabase.from('vigilantes').select('*').order('created_at', { ascending: false })
        ])
        if (cfg) setConfig(cfg)
        if (vigs) setVigilantes(vigs)
    }, [supabase])

    useEffect(() => {
        cargarDatos()

        // Tiempo real — vigilantes
        const chVigs = supabase.channel('config_vigilantes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'vigilantes' }, cargarDatos)
            .subscribe()

        // Tiempo real — configuracion (tarifas)
        const chCfg = supabase.channel('config_tarifas')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion' }, cargarDatos)
            .subscribe()

        return () => {
            supabase.removeChannel(chVigs)
            supabase.removeChannel(chCfg)
        }
    }, [cargarDatos, supabase])

    // Editar vigilante
    const handleEditar = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        if (!editando) return
        setLoadingEdit(true); setError('')
        const fd = new FormData(e.currentTarget)
        const res = await editarVigilante(editando.id, fd)
        if (res?.error) { setError(res.error) }
        else { setEditando(null); await cargarDatos() }
        setLoadingEdit(false)
    }

    // Eliminar vigilante
    const handleEliminar = async () => {
        if (!eliminando) return
        setLoadingDel(true); setError('')
        const res = await eliminarVigilante(eliminando.id)
        if (res?.error) { setError(res.error) }
        else { setEliminando(null); await cargarDatos() }
        setLoadingDel(false)
    }

    // Crear vigilante
    const handleCrear = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setLoadingCrear(true); setErrorCrear('')
        const fd = new FormData(e.currentTarget)
        const res = await crearVigilante(fd)
        if (res?.error) { setErrorCrear(res.error) }
        else { (e.target as HTMLFormElement).reset(); await cargarDatos() }
        setLoadingCrear(false)
    }

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Configuración" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 fade-in">

                    <div>
                        <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900 dark:text-gray-100">Configuración</h1>
                        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">Tarifas y gestión de vigilantes</p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

                        {/* TARIFAS */}
                        <div className="bg-white dark:bg-neutral-900 rounded-xl sm:rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <Car size={16} className="text-gray-500 dark:text-gray-400" />
                                <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Tarifas de visitantes</h2>
                            </div>
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-neutral-800/60 border border-gray-100 dark:border-neutral-800 mb-4">
                                <Clock size={15} className="text-gray-400 dark:text-gray-500 mt-0.5 shrink-0" />
                                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                                    Las primeras <strong>2 horas son gratuitas</strong>. Luego se cobra 1 tarifa por cada <strong>12 horas</strong> o fracción.
                                </p>
                            </div>
                            <form action={guardarTarifas} className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Tarifa carro ($)</label>
                                        <input name="tarifa_carro" type="number" defaultValue={config?.tarifa_carro}
                                            required min="0" className={`${inputClass} text-base font-bold`} />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tarifa moto ($)</label>
                                        <input name="tarifa_moto" type="number" defaultValue={config?.tarifa_moto}
                                            required min="0" className={`${inputClass} text-base font-bold`} />
                                    </div>
                                </div>
                                <button type="submit"
                                    className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all">
                                    Guardar tarifas
                                </button>
                            </form>
                        </div>

                        {/* CREAR VIGILANTE */}
                        <div className="bg-white dark:bg-neutral-900 rounded-xl sm:rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <UserPlus size={16} className="text-gray-500 dark:text-gray-400" />
                                <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Crear vigilante</h2>
                            </div>
                            <form onSubmit={handleCrear} className="space-y-3">
                                <div>
                                    <label className={labelClass}>Cédula</label>
                                    <input name="cedula" placeholder="Número de cédula" required className={inputClass} />
                                </div>
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    <input name="nombre" placeholder="Nombre del vigilante" required className={inputClass} />
                                </div>
                                {errorCrear && (
                                    <p className="text-xs text-red-500 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-800/40 rounded-lg px-3 py-2">{errorCrear}</p>
                                )}
                                <button type="submit" disabled={loadingCrear}
                                    className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                    {loadingCrear ? 'Creando...' : 'Crear vigilante'}
                                </button>
                            </form>
                        </div>
                    </div>

                    {/* LISTA VIGILANTES */}
                    <div className="bg-white dark:bg-neutral-900 rounded-xl sm:rounded-2xl border border-gray-100 dark:border-neutral-800 overflow-hidden">
                        <div className="flex items-center gap-2 px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-neutral-800">
                            <ShieldCheck size={16} className="text-gray-500 dark:text-gray-400" />
                            <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm sm:text-base">Personal activo</h2>
                            <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">
                                {vigilantes.length} vigilante{vigilantes.length !== 1 ? 's' : ''}
                            </span>
                        </div>

                        {vigilantes.length === 0 ? (
                            <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-10">Sin vigilantes registrados</p>
                        ) : (
                            <div className="divide-y divide-gray-50">
                                {vigilantes.map(v => (
                                    <div key={v.id} className="flex items-center gap-3 px-4 sm:px-6 py-3.5">
                                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gray-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                                            <span className="text-xs font-bold text-gray-500 dark:text-gray-400">{v.nombre?.charAt(0)?.toUpperCase()}</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{v.nombre}</p>
                                            <p className="text-xs text-gray-400 dark:text-gray-500 font-mono">{v.cedula}</p>
                                        </div>
                                        <p className="text-xs text-gray-300 dark:text-gray-600 hidden sm:block shrink-0">
                                            {fmtFechaCol(v.created_at)}
                                        </p>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button onClick={() => { setEditando(v); setError('') }}
                                                className="p-2 rounded-lg text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors"
                                                title="Editar">
                                                <Pencil size={15} />
                                            </button>
                                            <button onClick={() => { setEliminando(v); setError('') }}
                                                className="p-2 rounded-lg text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:bg-red-500/10 transition-colors"
                                                title="Eliminar">
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                </main>
            </div>

            {/* MODAL EDITAR */}
            <Dialog open={!!editando} onOpenChange={o => { if (!o) setEditando(null) }}>
                <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 dark:border-neutral-800 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100 dark:border-neutral-800">
                        <DialogTitle className="text-base font-semibold">Editar vigilante</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleEditar} className="px-5 py-5 space-y-3">
                        {error && (
                            <p className="text-xs text-red-500 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-800/40 rounded-lg px-3 py-2">{error}</p>
                        )}
                        <div>
                            <label className={labelClass}>Cédula</label>
                            <input name="cedula" defaultValue={editando?.cedula} required
                                className={inputClass} placeholder="Número de cédula" />
                        </div>
                        <div>
                            <label className={labelClass}>Nombre completo</label>
                            <input name="nombre" defaultValue={editando?.nombre} required
                                className={inputClass} placeholder="Nombre del vigilante" />
                        </div>
                        <div className="flex gap-3 pt-1">
                            <button type="button" onClick={() => setEditando(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                                Cancelar
                            </button>
                            <button type="submit" disabled={loadingEdit}
                                className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                {loadingEdit ? 'Guardando...' : 'Guardar cambios'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL CONFIRMAR ELIMINACIÓN */}
            <Dialog open={!!eliminando} onOpenChange={o => { if (!o) setEliminando(null) }}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-gray-100 dark:border-neutral-800 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <DialogTitle className="sr-only">Confirmar eliminación de vigilante</DialogTitle>
                    <div className="px-5 py-6 space-y-4">
                        <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                            <AlertTriangle size={18} className="text-red-500" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base">¿Eliminar vigilante?</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                Se eliminará permanentemente a <strong>{eliminando?.nombre}</strong> y su nombre dejará de aparecer en los registros.
                            </p>
                        </div>
                        {error && (
                            <p className="text-xs text-red-500 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-800/40 rounded-lg px-3 py-2">{error}</p>
                        )}
                        <div className="flex gap-3">
                            <button onClick={() => setEliminando(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleEliminar} disabled={loadingDel}
                                className="flex-1 py-3 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 active:scale-[0.98] transition-all disabled:opacity-50">
                                {loadingDel ? 'Eliminando...' : 'Sí, eliminar'}
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}