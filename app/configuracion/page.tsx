'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { guardarTarifas, guardarTema, guardarModoTema, crearVigilante, editarVigilante, eliminarVigilante } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Settings, Clock, ShieldCheck, UserPlus, Car, Pencil, Trash2, AlertTriangle, Moon, Sun } from 'lucide-react'
import { fmtFechaCol } from '@/lib/utils'
import {
    hhmmAMinutos, minutosAHhmm, minutosATexto12h, esTemaOscuro, resolverOscuro, aplicarTema, guardarModo,
    normalizarModo, HORARIO_POR_DEFECTO, leerPreferenciaPersonal, guardarPreferenciaPersonal, EVENTO_TEMA,
    type ModoTema,
} from '@/lib/theme'

// ── Paleta compartida con el Sidebar y el resto del panel ──────
// tinta violeta #1c1630 / #161027 · caléndula #ffb020 → #ff7a2f.
const inputClass = `w-full px-3 py-3 text-sm rounded-xl border border-line
  focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 bg-surface text-ink transition-all`
const labelClass = "block text-xs font-bold text-muted-ink uppercase tracking-widest mb-1.5"

// Ahora apunta a la tabla vigilantes, no a perfiles
type Vigilante = { id: string; nombre: string; cedula: string; created_at: string }
type Config = { tarifa_carro: number; tarifa_moto: number; tema_oscuro_desde?: string | null; tema_claro_desde?: string | null; tema_modo?: string | null }

function ConfiguracionAdmin() {
    const [config, setConfig] = useState<Config | null>(null)
    const [vigilantes, setVigilantes] = useState<Vigilante[]>([])
    const [editando, setEditando] = useState<Vigilante | null>(null)
    const [eliminando, setEliminando] = useState<Vigilante | null>(null)
    const [loadingEdit, setLoadingEdit] = useState(false)
    const [loadingDel, setLoadingDel] = useState(false)
    const [error, setError] = useState('')
    const [loadingTema, setLoadingTema] = useState(false)
    const [temaMsg, setTemaMsg] = useState<{ ok: boolean; texto: string } | null>(null)
    const [guardandoModo, setGuardandoModo] = useState(false)
    const [modoMsg, setModoMsg] = useState<string>('')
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

    // Horas del tema oscuro automático (valen para todos los usuarios)
    const handleGuardarTema = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setLoadingTema(true); setTemaMsg(null)
        const res = await guardarTema(new FormData(e.currentTarget))
        setTemaMsg(res?.error ? { ok: false, texto: res.error } : { ok: true, texto: 'Guardado. Todos los usuarios conectados ya recibieron el cambio.' })
        setLoadingTema(false)
    }

    const modo: ModoTema = normalizarModo(config?.tema_modo)

    const oscuroDesde = hhmmAMinutos(config?.tema_oscuro_desde, HORARIO_POR_DEFECTO.oscuroDesde)
    const claroDesde = hhmmAMinutos(config?.tema_claro_desde, HORARIO_POR_DEFECTO.claroDesde)

    // Modo del tema (automático / claro / oscuro): se guarda al tocar y vale para todos los usuarios
    const handleCambiarModo = async (nuevo: ModoTema) => {
        if (nuevo === modo || guardandoModo) return
        const anterior = modo
        setGuardandoModo(true); setModoMsg('')
        setConfig(c => ({ ...(c ?? { tarifa_carro: 0, tarifa_moto: 0 }), tema_modo: nuevo }))
        // Vista previa inmediata en este equipo
        const horario = { oscuroDesde, claroDesde }
        guardarModo(nuevo)
        aplicarTema(resolverOscuro(nuevo, horario))
        const res = await guardarModoTema(nuevo)
        if (res?.error) {
            setConfig(c => c ? { ...c, tema_modo: anterior } : c)
            guardarModo(anterior)
            aplicarTema(resolverOscuro(anterior, horario))
            setModoMsg(res.error)
        }
        setGuardandoModo(false)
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
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="flex flex-col min-h-dvh ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-6 fade-in">

                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                            <Settings size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                        </span>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-ink leading-tight">Configuración</h1>
                            <p className="text-xs sm:text-sm text-muted-ink mt-0.5">Tarifas y gestión de vigilantes</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

                        {/* TARIFAS */}
                        <div className="bg-surface rounded-2xl sm:rounded-2xl border border-line shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-4 sm:p-6">
                            <div className="flex items-center gap-2.5 mb-4">
                                <span className="w-8 h-8 rounded-xl bg-tint-amber flex items-center justify-center shrink-0">
                                    <Car size={15} className="text-ember" />
                                </span>
                                <h2 className="font-black text-ink text-sm sm:text-base">Tarifas de visitantes</h2>
                            </div>
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-2 border border-line-soft mb-4">
                                <Clock size={15} className="text-muted-ink mt-0.5 shrink-0" />
                                <p className="text-xs text-ink-2 leading-relaxed">
                                    Las primeras <strong className="text-ink">2 horas son gratuitas</strong>. Luego se cobra 1 tarifa por cada <strong className="text-ink">12 horas</strong> o fracción.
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
                                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all">
                                    Guardar tarifas
                                </button>
                            </form>
                        </div>

                        {/* CREAR VIGILANTE */}
                        <div className="bg-surface rounded-2xl sm:rounded-2xl border border-line shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-4 sm:p-6">
                            <div className="flex items-center gap-2.5 mb-4">
                                <span className="w-8 h-8 rounded-xl bg-tint-amber flex items-center justify-center shrink-0">
                                    <UserPlus size={15} className="text-ember" />
                                </span>
                                <h2 className="font-black text-ink text-sm sm:text-base">Crear vigilante</h2>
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
                                    <p className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{errorCrear}</p>
                                )}
                                <button type="submit" disabled={loadingCrear}
                                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none">
                                    {loadingCrear ? 'Creando...' : 'Crear vigilante'}
                                </button>
                            </form>
                        </div>

                        {/* TEMA OSCURO AUTOMÁTICO */}
                        <div className="lg:col-span-2 bg-surface rounded-2xl border border-line shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-4 sm:p-6">
                            <div className="flex items-center gap-2.5 mb-4">
                                <span className="w-8 h-8 rounded-xl bg-tint-amber flex items-center justify-center shrink-0">
                                    <Moon size={15} className="text-ember" />
                                </span>
                                <h2 className="font-black text-ink text-sm sm:text-base">Tema de la aplicación</h2>
                            </div>

                            {/* Modo: automático / siempre claro / siempre oscuro */}
                            <div role="radiogroup" aria-label="Modo del tema" className="grid grid-cols-3 gap-2 max-w-md mb-2">
                                {([
                                    { valor: 'auto' as ModoTema, texto: 'Automático', icono: Clock },
                                    { valor: 'claro' as ModoTema, texto: 'Siempre claro', icono: Sun },
                                    { valor: 'oscuro' as ModoTema, texto: 'Siempre oscuro', icono: Moon },
                                ]).map(({ valor, texto, icono: Icono }) => {
                                    const activo = modo === valor
                                    return (
                                        <button key={valor} type="button" role="radio" aria-checked={activo}
                                            disabled={guardandoModo}
                                            onClick={() => handleCambiarModo(valor)}
                                            className={`flex flex-col items-center justify-center gap-1.5 px-2 py-3 rounded-xl border text-xs font-bold text-center transition-all disabled:opacity-60
                                                focus-visible:outline-2 focus-visible:outline-[#ffb020]
                                                ${activo
                                                    ? 'border-[#ffb020] bg-tint-amber text-ink ring-2 ring-[#ffb020]/25'
                                                    : 'border-line bg-surface-2 text-muted-ink hover:text-ink hover:bg-surface-3'}`}>
                                            <Icono size={18} className={activo ? 'text-ember' : ''} aria-hidden />
                                            {texto}
                                        </button>
                                    )
                                })}
                            </div>
                            <p className="text-xs text-muted-ink mb-4">Aplica a todos los usuarios y roles, y cambia en tiempo real.</p>
                            {modoMsg && (
                                <p role="status" className="text-xs rounded-lg px-3 py-2 border mb-4 text-red-500 bg-red-50 border-red-100">{modoMsg}</p>
                            )}

                            {modo !== 'auto' ? (
                                <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-2 border border-line-soft">
                                    {modo === 'oscuro'
                                        ? <Moon size={15} className="text-muted-ink mt-0.5 shrink-0" />
                                        : <Sun size={15} className="text-muted-ink mt-0.5 shrink-0" />}
                                    <p className="text-xs text-ink-2 leading-relaxed">
                                        La aplicación se muestra siempre en tema <strong className="text-ink">{modo}</strong>, sin importar la hora.
                                        Elige <strong className="text-ink">Automático</strong> para volver a usar el horario de día y noche.
                                    </p>
                                </div>
                            ) : (<>
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-2 border border-line-soft mb-4">
                                <Clock size={15} className="text-muted-ink mt-0.5 shrink-0" />
                                <p className="text-xs text-ink-2 leading-relaxed">
                                    La aplicación pasa sola a tema oscuro a las <strong className="text-ink">{minutosATexto12h(oscuroDesde)}</strong> y
                                    vuelve a tema claro a las <strong className="text-ink">{minutosATexto12h(claroDesde)}</strong> (hora de Colombia).
                                    Aplica a todos los usuarios y roles, y cambia en tiempo real sin recargar la página.
                                    Ahora mismo se muestra el tema <strong className="text-ink">{esTemaOscuro({ oscuroDesde, claroDesde }) ? 'oscuro' : 'claro'}</strong>.
                                </p>
                            </div>
                            <form onSubmit={handleGuardarTema} className="space-y-3">
                                <div className="grid grid-cols-2 gap-3 max-w-md">
                                    <div>
                                        <label htmlFor="tema_oscuro_desde" className={labelClass}>Oscuro desde</label>
                                        <input id="tema_oscuro_desde" name="tema_oscuro_desde" type="time" required
                                            key={`o-${minutosAHhmm(oscuroDesde)}`} defaultValue={minutosAHhmm(oscuroDesde)}
                                            className={`${inputClass} text-base font-bold`} />
                                    </div>
                                    <div>
                                        <label htmlFor="tema_claro_desde" className={labelClass}>Claro desde</label>
                                        <input id="tema_claro_desde" name="tema_claro_desde" type="time" required
                                            key={`c-${minutosAHhmm(claroDesde)}`} defaultValue={minutosAHhmm(claroDesde)}
                                            className={`${inputClass} text-base font-bold`} />
                                    </div>
                                </div>
                                {temaMsg && (
                                    <p role="status" className={`text-xs rounded-lg px-3 py-2 border ${temaMsg.ok
                                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 border-emerald-100'
                                        : 'text-red-500 bg-red-50 border-red-100'}`}>{temaMsg.texto}</p>
                                )}
                                <button type="submit" disabled={loadingTema}
                                    className="w-full sm:w-auto sm:px-8 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none">
                                    {loadingTema ? 'Guardando...' : 'Guardar horario'}
                                </button>
                            </form>
                            </>)}
                        </div>
                    </div>

                    {/* LISTA VIGILANTES */}
                    <div className="bg-surface rounded-2xl sm:rounded-2xl border border-line shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] overflow-hidden">
                        <div className="flex items-center gap-2.5 px-4 sm:px-6 py-4 border-b border-line-soft">
                            <span className="w-8 h-8 rounded-xl bg-tint-amber flex items-center justify-center shrink-0">
                                <ShieldCheck size={15} className="text-ember" />
                            </span>
                            <h2 className="font-black text-ink text-sm sm:text-base">Personal activo</h2>
                            <span className="ml-auto text-xs font-bold text-muted-ink bg-app px-2.5 py-1 rounded-md">
                                {vigilantes.length} vigilante{vigilantes.length !== 1 ? 's' : ''}
                            </span>
                        </div>

                        {vigilantes.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 gap-3">
                                <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                                    <ShieldCheck size={24} strokeWidth={1.5} className="text-[#d3cbe6]" />
                                </div>
                                <p className="text-sm font-bold text-muted-ink">Sin vigilantes registrados</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-line-soft">
                                {vigilantes.map(v => (
                                    <div key={v.id} className="flex items-center gap-3 px-4 sm:px-6 py-3.5 hover:bg-surface-2/70 transition-colors">
                                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0">
                                            <span className="text-xs font-black text-[#2a1600]">{v.nombre?.charAt(0)?.toUpperCase()}</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-ink truncate">{v.nombre}</p>
                                            <p className="text-xs text-muted-ink font-mono">{v.cedula}</p>
                                        </div>
                                        <p className="text-xs text-faint hidden sm:block shrink-0">
                                            {fmtFechaCol(v.created_at)}
                                        </p>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button onClick={() => { setEditando(v); setError('') }}
                                                className="p-2 rounded-lg text-muted-ink hover:text-ember hover:bg-tint-amber transition-colors"
                                                title="Editar">
                                                <Pencil size={15} />
                                            </button>
                                            <button onClick={() => { setEliminando(v); setError('') }}
                                                className="p-2 rounded-lg text-muted-ink hover:text-red-500 hover:bg-red-50 transition-colors"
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
                <DialogContent closeTone="light" className="sm:max-w-md rounded-2xl border-line p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 pr-14 border-b border-white/10 bg-[#161027]">
                        <DialogTitle className="text-base font-black text-white">Editar vigilante</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleEditar} className="px-5 py-5 space-y-3">
                        {error && (
                            <p className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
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
                                className="flex-1 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                                Cancelar
                            </button>
                            <button type="submit" disabled={loadingEdit}
                                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none">
                                {loadingEdit ? 'Guardando...' : 'Guardar cambios'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL CONFIRMAR ELIMINACIÓN */}
            <Dialog open={!!eliminando} onOpenChange={o => { if (!o) setEliminando(null) }}>
                <DialogContent className="sm:max-w-sm rounded-2xl border-line p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full">
                    <DialogTitle className="sr-only">Confirmar eliminación de vigilante</DialogTitle>
                    <div className="px-5 py-6 space-y-4">
                        <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
                            <AlertTriangle size={18} className="text-red-500" />
                        </div>
                        <div>
                            <h3 className="font-black text-ink text-base">¿Eliminar vigilante?</h3>
                            <p className="text-sm text-muted-ink mt-1">
                                Se eliminará permanentemente a <strong className="text-ink">{eliminando?.nombre}</strong> y su nombre dejará de aparecer en los registros.
                            </p>
                        </div>
                        {error && (
                            <p className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
                        )}
                        <div className="flex gap-3">
                            <button onClick={() => setEliminando(null)}
                                className="flex-1 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleEliminar} disabled={loadingDel}
                                className="flex-1 py-3 rounded-xl bg-red-500 text-white text-sm font-black hover:bg-red-600 active:scale-[0.98] transition-all disabled:opacity-50">
                                {loadingDel ? 'Eliminando...' : 'Sí, eliminar'}
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}

// ── Vista para vigilantes: solo las opciones que les corresponden (por ahora, el tema) ──
function ConfiguracionVigilante({ userId }: { userId: string }) {
    const [preferencia, setPreferencia] = useState<ModoTema>('auto')
    const [oscuroAhora, setOscuroAhora] = useState(false)

    useEffect(() => {
        const p = leerPreferenciaPersonal()
        setPreferencia(p && p.u === userId ? p.m : 'auto')

        // Refleja el tema que realmente se está mostrando (lo aplica ThemeSync)
        const el = document.documentElement
        const leer = () => setOscuroAhora(el.classList.contains('dark'))
        leer()
        const obs = new MutationObserver(leer)
        obs.observe(el, { attributes: true, attributeFilter: ['class'] })
        return () => obs.disconnect()
    }, [userId])

    const elegir = (nuevo: ModoTema) => {
        setPreferencia(nuevo)
        guardarPreferenciaPersonal(userId, nuevo)
        window.dispatchEvent(new Event(EVENTO_TEMA)) // ThemeSync recalcula al instante
    }

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="flex flex-col min-h-dvh ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-6 fade-in">

                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                            <Settings size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                        </span>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-ink leading-tight">Configuración</h1>
                            <p className="text-xs sm:text-sm text-muted-ink mt-0.5">Tus preferencias</p>
                        </div>
                    </div>

                    <div className="bg-surface rounded-2xl border border-line shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-4 sm:p-6 max-w-2xl">
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-8 h-8 rounded-xl bg-tint-amber flex items-center justify-center shrink-0">
                                <Moon size={15} className="text-ember" />
                            </span>
                            <h2 className="font-black text-ink text-sm sm:text-base">Tema</h2>
                        </div>

                        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2 max-w-md mb-2">
                            {([
                                { valor: 'auto' as ModoTema, texto: 'Automático', icono: Clock },
                                { valor: 'claro' as ModoTema, texto: 'Siempre claro', icono: Sun },
                                { valor: 'oscuro' as ModoTema, texto: 'Siempre oscuro', icono: Moon },
                            ]).map(({ valor, texto, icono: Icono }) => {
                                const activo = preferencia === valor
                                return (
                                    <button key={valor} type="button" role="radio" aria-checked={activo}
                                        onClick={() => elegir(valor)}
                                        className={`flex flex-col items-center justify-center gap-1.5 px-2 py-3 rounded-xl border text-xs font-bold text-center transition-all
                                            focus-visible:outline-2 focus-visible:outline-[#ffb020]
                                            ${activo
                                                ? 'border-[#ffb020] bg-tint-amber text-ink ring-2 ring-[#ffb020]/25'
                                                : 'border-line bg-surface-2 text-muted-ink hover:text-ink hover:bg-surface-3'}`}>
                                        <Icono size={18} className={activo ? 'text-ember' : ''} aria-hidden />
                                        {texto}
                                    </button>
                                )
                            })}
                        </div>
                        <p className="text-xs text-muted-ink mb-4">Solo cambia cómo ves la aplicación en este dispositivo.</p>

                        <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-2 border border-line-soft">
                            <Clock size={15} className="text-muted-ink mt-0.5 shrink-0" />
                            <p className="text-xs text-ink-2 leading-relaxed">
                                {preferencia === 'auto'
                                    ? <>En <strong className="text-ink">Automático</strong> la aplicación sigue la configuración general que define el administrador (por horario de día y noche, o fija). </>
                                    : <>La aplicación se muestra siempre en tema <strong className="text-ink">{preferencia}</strong> para ti, sin importar la hora ni la configuración general. </>}
                                Ahora mismo se muestra el tema <strong className="text-ink">{oscuroAhora ? 'oscuro' : 'claro'}</strong>.
                            </p>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    )
}

// ── Punto de entrada: elige la vista según el rol ──
export default function ConfiguracionPage() {
    // undefined = cargando · null = sin sesión
    const [sesion, setSesion] = useState<{ id: string; rol: string } | null | undefined>(undefined)

    useEffect(() => {
        const supabase = createClient()
        supabase.auth.getSession().then(async ({ data: { session } }) => {
            if (!session?.user) { setSesion(null); return }
            const { data } = await supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
            setSesion({ id: session.user.id, rol: data?.rol ?? '' })
        })
    }, [])

    if (!sesion) {
        return (
            <div className="min-h-dvh bg-app">
                <Sidebar />
            </div>
        )
    }
    return sesion.rol === 'admin' ? <ConfiguracionAdmin /> : <ConfiguracionVigilante userId={sesion.id} />
}
