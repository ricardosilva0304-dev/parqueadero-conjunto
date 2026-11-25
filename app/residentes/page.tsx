'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'
import { useConfig } from '@/lib/config-store'
import { Sidebar } from '@/components/sidebar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Users, Trash2, PlusCircle, UserCheck, Eye, Lock, Search, Home, ChevronRight, Building2,
    Phone, X, List, LayoutGrid, CheckCircle2,
} from 'lucide-react'

const TORRES = ['5', '6', '7', '8', '1']
const PISOS = ['1', '2', '3', '4', '5', '6']
const APTOS_POR_PISO = ['01', '02', '03', '04']

// Distribución de cada torre: lista de filas (piso) con los números de apartamento.
// Torres 5-8: 6 pisos x 4 aptos. Torre 1: un solo nivel con los aptos 101 a 105.
type FilaPiso = { piso: string; aptos: string[] }
const FILAS_TORRE_1: FilaPiso[] = [{ piso: '1', aptos: ['101', '102', '103', '104', '105'] }]
const FILAS_ESTANDAR: FilaPiso[] = PISOS.map(piso => ({ piso, aptos: APTOS_POR_PISO.map(suf => `${piso}${suf}`) }))
const filasDeTorre = (t: string): FilaPiso[] => (t === '1' ? FILAS_TORRE_1 : FILAS_ESTANDAR)
const totalAptosTorre = (t: string) => filasDeTorre(t).reduce((n, f) => n + f.aptos.length, 0)
const columnasDeTorre = (t: string) => Math.max(...filasDeTorre(t).map(f => f.aptos.length))

// ── Estilos de formulario ───────────────────────────────────────
const inputClass = `w-full px-3 py-3 text-sm rounded-xl border border-line
  focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 bg-surface placeholder:text-faint text-ink transition-all`
const inputReadClass = `w-full px-3 py-3 text-sm rounded-xl border border-line-soft
  bg-surface-2 text-ink-2`
const labelClass = "block text-xs font-bold text-muted-ink uppercase tracking-widest mb-1.5"

// Colores por rol de ocupante — propietario en color de marca, arrendatario
// en fucsia, vacío en gris.
function colorOcupante(ocupado: boolean, arrendatario: boolean) {
    if (!ocupado) return 'bg-surface-3 text-faint'
    return arrendatario
        ? 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white'
        : 'bg-gradient-to-br from-brand to-brand-2 text-brand-ink'
}

// Detecta si la pantalla es ancha (para mostrar la ficha como panel fijo en vez de hoja)
function useMediaQuery(consulta: string) {
    const [ok, setOk] = useState(false)
    useEffect(() => {
        const m = window.matchMedia(consulta)
        const f = () => setOk(m.matches)
        f()
        m.addEventListener('change', f)
        return () => m.removeEventListener('change', f)
    }, [consulta])
    return ok
}

function Avatar({ ocupado, arrendatario, nombre, size = 'md' }: {
    ocupado: boolean; arrendatario: boolean; nombre?: string; size?: 'md' | 'lg'
}) {
    return (
        <span className={`shrink-0 flex items-center justify-center font-black
            ${size === 'lg' ? 'w-12 h-12 rounded-2xl text-lg' : 'w-11 h-11 rounded-xl text-sm'}
            ${colorOcupante(ocupado, arrendatario)}`}>
            {ocupado ? (nombre?.charAt(0)?.toUpperCase() || '?') : <Home size={size === 'lg' ? 20 : 17} aria-hidden />}
        </span>
    )
}

// ── Fila de la lista / resultados de búsqueda ───────────────────
function FilaApto({ torre, numero, apto, clickeable, activa, mostrarTorre, vacioTexto, onAbrir }: {
    torre: string; numero: string; apto: any; clickeable: boolean; activa: boolean
    mostrarTorre?: boolean; vacioTexto: string; onAbrir: () => void
}) {
    const ocupado = !!apto?.titular_nombre
    const arrendatario = apto?.titular_tipo === 'arrendatario'
    const nFam = apto?.miembros?.length || 0
    return (
        <div
            role="button"
            tabIndex={clickeable ? 0 : -1}
            aria-disabled={!clickeable}
            onClick={() => clickeable && onAbrir()}
            onKeyDown={e => { if (clickeable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onAbrir() } }}
            className={`flex items-center gap-3 px-4 py-3 outline-none transition-colors
                focus-visible:bg-surface-2
                ${clickeable ? 'cursor-pointer hover:bg-surface-2' : 'opacity-45 cursor-default'}
                ${activa ? 'bg-tint-amber hover:bg-tint-amber' : ''}`}
        >
            <Avatar ocupado={ocupado} arrendatario={arrendatario} nombre={apto?.titular_nombre} />
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-black text-muted-ink tabular-nums">
                        {mostrarTorre ? `Torre ${torre} · ` : ''}Apto {numero}
                    </span>
                    {arrendatario && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-fuchsia-50 text-fuchsia-600 dark:text-fuchsia-300 font-bold uppercase tracking-wide shrink-0">
                            Arrendatario
                        </span>
                    )}
                </div>
                {ocupado ? (
                    <>
                        <p className="text-[15px] font-extrabold text-ink leading-tight truncate mt-0.5">{apto.titular_nombre}</p>
                        <p className="text-xs text-muted-ink mt-0.5 truncate">
                            {apto.titular_telefono || 'Sin teléfono'}
                            {nFam > 0 && <span className="text-faint"> · +{nFam} familiar{nFam > 1 ? 'es' : ''}</span>}
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-faint mt-0.5">{vacioTexto}</p>
                )}
            </div>
            {ocupado && apto.titular_telefono && (
                <a
                    href={`tel:${apto.titular_telefono}`}
                    onClick={e => e.stopPropagation()}
                    aria-label={`Llamar a ${apto.titular_nombre}`}
                    className="shrink-0 w-10 h-10 rounded-xl bg-surface-3 text-ink-2 hover:bg-tint-amber-2 hover:text-ember flex items-center justify-center transition-colors"
                >
                    <Phone size={16} aria-hidden />
                </a>
            )}
            {clickeable && <ChevronRight size={16} className="text-fainter shrink-0" aria-hidden />}
        </div>
    )
}

// ── Ventana del edificio (vista fachada) ────────────────────────
function VentanaApto({ numero, apto, clickeable, activa, isAdmin, onAbrir }: {
    numero: string; apto: any; clickeable: boolean; activa: boolean; isAdmin: boolean; onAbrir: () => void
}) {
    const ocupado = !!apto?.titular_nombre
    const arrendatario = apto?.titular_tipo === 'arrendatario'
    return (
        <button
            type="button"
            onClick={onAbrir}
            disabled={!clickeable}
            className={`relative text-left rounded-xl border p-2.5 min-h-[4.5rem] transition-all outline-none
                focus-visible:ring-2 focus-visible:ring-brand
                ${ocupado
                    ? `bg-surface border-line border-l-[3px] ${arrendatario ? 'border-l-fuchsia-500' : 'border-l-brand'}`
                    : 'bg-surface-2 border-line-soft border-dashed'}
                ${activa ? 'ring-2 ring-brand border-brand' : ''}
                ${clickeable ? 'hover:-translate-y-0.5 hover:border-tint-amber-line active:scale-[0.98]' : 'opacity-50 cursor-default'}`}
        >
            <span className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-black text-muted-ink tabular-nums">{numero}</span>
                {ocupado && (
                    <span aria-hidden className={`w-2 h-2 rounded-full ${arrendatario ? 'bg-fuchsia-500' : 'bg-brand'}`} />
                )}
            </span>
            {ocupado
                ? <span className="mt-1.5 block text-xs font-extrabold text-ink leading-tight line-clamp-2">{apto.titular_nombre}</span>
                : <span className="mt-1.5 block text-xs text-fainter">{isAdmin ? 'Vacío' : '—'}</span>}
        </button>
    )
}

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [esAdminReal, setIsAdmin] = useState(false)
    // El admin edita siempre; el vigilante solo si el admin activó «Editar propietarios» (Configuración → Permisos)
    const permisosCfg = useConfig().permisos
    const isAdmin = esAdminReal || permisosCfg.editar_propietarios
    const [perfilCargado, setPerfilCargado] = useState(false)
    const [torreActiva, setTorreActiva] = useState('5')
    const [vista, setVista] = useState<'edificio' | 'lista'>('edificio')
    const [busqueda, setBusqueda] = useState('')
    const [sel, setSel] = useState<{ torre: string; numero: string } | null>(null)
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'propietario' })
    const [miembros, setMiembros] = useState<{ nombre: string; telefono: string; tipo: string }[]>([])
    const [guardando, setGuardando] = useState(false)
    const [guardadoOk, setGuardadoOk] = useState(false)
    const [errorGuardar, setErrorGuardar] = useState('')

    const esXl = useMediaQuery('(min-width: 1280px)')
    const supabase = useRef(createClient()).current

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user) {
                supabase.from('perfiles').select('id, nombre, rol').eq('id', session.user.id).single()
                    .then(({ data }) => { setIsAdmin(data?.rol === 'admin'); setPerfilCargado(true) })
            } else { setPerfilCargado(true) }
        })

        const fetch = async () => {
            const { data } = await supabase.from('apartamentos').select('*')
            if (data) setApartamentosBD(data)
        }
        fetch()

        const ch = supabase.channel('aptos_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'apartamentos' }, fetch)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [])

    // En celular la lista de nombres es más cómoda que la fachada
    useEffect(() => { if (window.innerWidth < 640) setVista('lista') }, [])

    const aptoData = (t: string, n: string) => apartamentosBD.find(a => a.torre === t && a.numero === n)

    const abrirApto = (torre: string, numero: string) => {
        const data = aptoData(torre, numero)
        if (data) {
            setTitular({ nombre: data.titular_nombre || '', telefono: data.titular_telefono || '', tipo: data.titular_tipo || 'propietario' })
            setMiembros((data.miembros || []).map((m: any) => ({ nombre: m.nombre || '', telefono: m.telefono || '', tipo: m.tipo || 'propietario' })))
        } else {
            if (!isAdmin) return
            setTitular({ nombre: '', telefono: '', tipo: 'propietario' })
            setMiembros([])
        }
        setTorreActiva(torre)
        setSel({ torre, numero })
        setGuardadoOk(false)
        setErrorGuardar('')
    }
    const cerrarFicha = () => { setSel(null); setGuardadoOk(false); setErrorGuardar('') }

    const handleGuardar = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAdmin || !sel) return
        setGuardando(true); setErrorGuardar(''); setGuardadoOk(false)
        try {
            await guardarApartamento({ torre: sel.torre, numero: sel.numero, titular_nombre: titular.nombre, titular_telefono: titular.telefono, titular_tipo: titular.tipo, miembros })
            if (esXl) {
                setGuardadoOk(true)
                setTimeout(() => setGuardadoOk(false), 2600)
            } else {
                cerrarFicha()
            }
        } catch (err: any) { setErrorGuardar(err.message || 'Error al guardar') }
        finally { setGuardando(false) }
    }

    const addFamiliar = () => setMiembros([...miembros, { nombre: '', telefono: '', tipo: 'propietario' }])
    const removeFamiliar = (i: number) => setMiembros(miembros.filter((_, idx) => idx !== i))
    const updateFamiliar = (i: number, campo: 'nombre' | 'telefono' | 'tipo', v: string) => {
        const n = [...miembros]; n[i][campo] = v; setMiembros(n)
    }

    // ── Estadísticas ──
    const ocupadosDe = (t: string) => apartamentosBD.filter(a => a.torre === t && a.titular_nombre)
    const arrendatariosDe = (t: string) => ocupadosDe(t).filter(a => a.titular_tipo === 'arrendatario').length
    const totalAptos = TORRES.reduce((n, t) => n + totalAptosTorre(t), 0)
    const totalOcupados = apartamentosBD.filter(a => a.titular_nombre).length
    const totalArrendatarios = apartamentosBD.filter(a => a.titular_tipo === 'arrendatario' && a.titular_nombre).length
    const totalVacios = totalAptos - totalOcupados

    // ── Búsqueda global (todas las torres): número, titular o familiares ──
    const q = busqueda.trim().toLowerCase()
    const buscando = q.length > 0
    const resultados = buscando
        ? TORRES.flatMap(t => filasDeTorre(t).flatMap(f => f.aptos.map(numero => ({ torre: t, numero, apto: aptoData(t, numero) }))))
            .filter(({ torre, numero, apto }) =>
                numero.includes(q) || `${torre}${numero}`.includes(q)
                || (apto?.titular_nombre || '').toLowerCase().includes(q)
                || (apto?.miembros || []).some((m: any) => (m.nombre || '').toLowerCase().includes(q)))
        : []

    const filasActivas = filasDeTorre(torreActiva)
    const ocupadosActiva = ocupadosDe(torreActiva).length
    const puedeAbrir = (apto: any) => isAdmin || !!apto?.titular_nombre
    const vacioTexto = isAdmin ? 'Vacío — toca para registrar' : 'Sin propietario registrado'

    // ── Ficha del apartamento (panel fijo en pantallas anchas, hoja en el resto) ──
    const ficha = sel ? (
        <form onSubmit={handleGuardar} className="flex flex-col flex-1 min-h-0">
            <div className="shrink-0 flex items-center gap-3 px-4 py-3.5 border-b border-line-soft bg-surface">
                <Avatar ocupado={!!titular.nombre} arrendatario={titular.tipo === 'arrendatario'} nombre={titular.nombre} size="lg" />
                <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink leading-none">Apartamento</p>
                    <p className="mt-1.5 text-base font-black text-ink truncate">Torre {sel.torre} · Apto {sel.numero}</p>
                    {!isAdmin && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-muted-ink"><Eye size={11} /> Solo lectura</p>
                    )}
                </div>
                <button type="button" onClick={cerrarFicha} aria-label="Cerrar ficha"
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-ink-2 hover:bg-surface-3 active:scale-[0.95] transition-all shrink-0">
                    <X size={19} />
                </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-5 space-y-5">
                {/* TITULAR */}
                <div>
                    <p className="text-xs font-bold text-ink uppercase tracking-wider mb-3 flex items-center gap-2">
                        <UserCheck size={13} className="text-ember" /> Titular
                    </p>
                    <div className="space-y-3">
                        <div>
                            <label className={labelClass}>Nombre completo</label>
                            {isAdmin
                                ? <input value={titular.nombre} onChange={e => setTitular({ ...titular, nombre: e.target.value })} placeholder="Nombre" required className={inputClass} />
                                : <div className={inputReadClass}>{titular.nombre || <span className="text-fainter">Sin registro</span>}</div>}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Teléfono</label>
                                {isAdmin
                                    ? <input value={titular.telefono} onChange={e => setTitular({ ...titular, telefono: e.target.value })} placeholder="300..." type="tel" className={inputClass} />
                                    : <div className={inputReadClass}>
                                        {titular.telefono ? <a href={`tel:${titular.telefono}`} className="text-ember font-semibold">{titular.telefono}</a> : <span className="text-fainter">—</span>}
                                    </div>}
                            </div>
                            <div>
                                <label className={labelClass}>Tipo</label>
                                {isAdmin
                                    ? <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                        <SelectTrigger className="border-line text-sm h-11 rounded-xl"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="propietario">Propietario</SelectItem>
                                            <SelectItem value="arrendatario">Arrendatario</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    : <div className={`${inputReadClass} capitalize`}>{titular.tipo}</div>}
                            </div>
                        </div>
                        {!isAdmin && titular.telefono && (
                            <a href={`tel:${titular.telefono}`}
                                className="flex items-center justify-center gap-2 h-12 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black
                                    shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all">
                                <Phone size={16} /> Llamar al titular
                            </a>
                        )}
                    </div>
                </div>

                {/* FAMILIARES */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                            <Users size={13} className="text-ember" /> Familiares ({miembros.length})
                        </p>
                        {isAdmin && (
                            <button type="button" onClick={addFamiliar}
                                className="flex items-center gap-1 text-xs font-bold text-ink-2 hover:text-ember transition-colors py-1 px-2">
                                <PlusCircle size={13} /> Añadir
                            </button>
                        )}
                    </div>

                    {miembros.length === 0
                        ? <p className="text-xs text-fainter py-2">Sin familiares registrados</p>
                        : (
                            <div className="space-y-2.5">
                                {miembros.map((m, i) => (
                                    <div key={i} className="rounded-xl border border-line-soft bg-surface-2 p-3 space-y-2">
                                        {isAdmin ? (
                                            <>
                                                <div className="flex gap-2 items-center min-w-0">
                                                    <input value={m.nombre} onChange={e => updateFamiliar(i, 'nombre', e.target.value)}
                                                        placeholder="Nombre completo" className={`${inputClass} flex-1 min-w-0 bg-surface`} />
                                                    <button type="button" onClick={() => removeFamiliar(i)} aria-label="Quitar familiar"
                                                        className="p-2.5 text-fainter hover:text-red-500 transition-colors shrink-0">
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <input value={m.telefono} onChange={e => updateFamiliar(i, 'telefono', e.target.value)}
                                                        placeholder="Tel. (opcional)" type="tel" className={`${inputClass} bg-surface`} />
                                                    <select value={m.tipo || 'propietario'} onChange={e => updateFamiliar(i, 'tipo', e.target.value)}
                                                        className={`${inputClass} bg-surface`}>
                                                        <option value="propietario">Propietario</option>
                                                        <option value="arrendatario">Arrendatario</option>
                                                    </select>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-sm font-bold text-ink truncate">{m.nombre || '—'}</span>
                                                    <span className="text-xs px-2 py-0.5 rounded-md bg-surface border border-line-soft text-ink-2 capitalize shrink-0">{m.tipo || 'propietario'}</span>
                                                </div>
                                                {m.telefono
                                                    ? <a href={`tel:${m.telefono}`} className="text-xs text-ember font-semibold">{m.telefono}</a>
                                                    : <span className="text-xs text-fainter">Sin teléfono</span>}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                </div>
            </div>

            {/* Botones fijos abajo */}
            <div className="shrink-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line-soft bg-surface space-y-2.5">
                {errorGuardar && <p role="alert" className="text-xs font-semibold text-red-500">{errorGuardar}</p>}
                {guardadoOk && (
                    <p role="status" className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={14} /> Cambios guardados
                    </p>
                )}
                {isAdmin ? (
                    <div className="flex gap-3">
                        <button type="button" onClick={cerrarFicha}
                            className="flex-1 py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                            Cancelar
                        </button>
                        <button type="submit" disabled={guardando}
                            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50">
                            {guardando ? 'Guardando...' : 'Guardar'}
                        </button>
                    </div>
                ) : (
                    <button type="button" onClick={cerrarFicha}
                        className="w-full py-3 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                        Cerrar
                    </button>
                )}
            </div>
        </form>
    ) : null

    // Con la hoja abierta (pantallas no anchas): Escape la cierra y la página de atrás no se desplaza
    const hojaVisible = !!sel && !esXl
    useEffect(() => {
        if (!hojaVisible) return
        const previo = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const alTecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrarFicha() }
        document.addEventListener('keydown', alTecla)
        return () => { document.body.style.overflow = previo; document.removeEventListener('keydown', alTecla) }
    }, [hojaVisible])

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

                    {/* ══ ENCABEZADO + BÚSQUEDA ══ */}
                    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0">
                            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                                <Building2 size={13} aria-hidden /> Conjunto residencial
                            </p>
                            <div className="mt-1.5 flex items-center gap-3 flex-wrap">
                                <h1 className="text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Propietarios</h1>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-line text-[11px] font-bold text-ink-2 uppercase tracking-wide">
                                        <Eye size={11} /> Solo lectura
                                    </span>
                                )}
                            </div>
                            <p className="mt-2 text-sm text-muted-ink">
                                <span className="font-bold text-ink tabular-nums">{totalOcupados}</span> de {totalAptos} ocupados ·{' '}
                                <span className="font-bold text-ink tabular-nums">{totalArrendatarios}</span> arrendatarios ·{' '}
                                <span className="font-bold text-ink tabular-nums">{totalVacios}</span> vacíos
                            </p>
                        </div>

                        <div className="relative w-full lg:w-[26rem]">
                            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                            <input
                                value={busqueda}
                                onChange={e => setBusqueda(e.target.value)}
                                placeholder="Buscar en todas las torres: nombre o apto…"
                                aria-label="Buscar propietario o apartamento"
                                className="w-full pl-10 pr-10 py-3 text-sm rounded-2xl border border-line bg-surface text-ink
                                    focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 placeholder:text-faint transition-all"
                            />
                            {buscando && (
                                <button onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                                    <X size={15} />
                                </button>
                            )}
                        </div>
                    </header>

                    {/* ══ TORRES (tarjetas con ocupación) ══ */}
                    <section aria-label="Torres" className="flex gap-2.5 overflow-x-auto snap-x scrollbar-none -mx-3 px-3 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible">
                        {TORRES.map(t => {
                            const total = totalAptosTorre(t)
                            const oc = ocupadosDe(t).length
                            const arr = arrendatariosDe(t)
                            const prop = oc - arr
                            const activa = torreActiva === t
                            return (
                                <button key={t} type="button"
                                    onClick={() => { setTorreActiva(t); setBusqueda('') }}
                                    aria-pressed={activa}
                                    className={`snap-start shrink-0 w-[10.5rem] sm:w-[12rem] lg:w-auto text-left rounded-2xl border p-3.5 sm:p-4 transition-all outline-none
                                        focus-visible:ring-2 focus-visible:ring-brand
                                        ${activa ? 'border-brand bg-tint-amber ring-2 ring-brand/25' : 'border-line bg-surface hover:border-tint-amber-line'}`}>
                                    <span className="flex items-center justify-between">
                                        <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Torre</span>
                                        <Building2 size={15} className={activa ? 'text-ember' : 'text-faint'} aria-hidden />
                                    </span>
                                    <span className="mt-1 block text-3xl font-black text-ink leading-none tabular-nums">{t}</span>
                                    <span className="mt-2 block text-xs font-semibold text-muted-ink tabular-nums">{oc} de {total} ocupados</span>
                                    <span className="mt-2.5 flex h-1.5 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
                                        <span className="h-full bg-brand" style={{ width: `${(prop / total) * 100}%` }} />
                                        <span className="h-full bg-fuchsia-500" style={{ width: `${(arr / total) * 100}%` }} />
                                    </span>
                                </button>
                            )
                        })}
                    </section>

                    {/* ══ CONTENIDO + FICHA ══ */}
                    <div className="flex items-start gap-4">
                        <section className="flex-1 min-w-0 rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">

                            {buscando ? (
                                <>
                                    <div className="px-4 py-3.5 bg-header flex items-center gap-3">
                                        <span className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0"><Search size={18} aria-hidden /></span>
                                        <div className="min-w-0">
                                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50 leading-none">Resultados</p>
                                            <p className="mt-1.5 text-base font-black text-white leading-none truncate">
                                                {resultados.length} {resultados.length === 1 ? 'apartamento' : 'apartamentos'} en todas las torres
                                            </p>
                                        </div>
                                    </div>
                                    {resultados.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-16 gap-3 px-4 text-center">
                                            <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                                                <Search size={24} strokeWidth={1.5} className="text-faint" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-muted-ink">Sin resultados</p>
                                                <p className="text-xs text-faint mt-0.5">Prueba con otro nombre o número de apartamento</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-line-soft">
                                            {resultados.map(({ torre, numero, apto }) => (
                                                <FilaApto key={`${torre}-${numero}`} torre={torre} numero={numero} apto={apto}
                                                    mostrarTorre vacioTexto={vacioTexto}
                                                    clickeable={puedeAbrir(apto)}
                                                    activa={sel?.torre === torre && sel?.numero === numero}
                                                    onAbrir={() => abrirApto(torre, numero)} />
                                            ))}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    {/* Tejado: torre activa + selector de vista */}
                                    <div className="px-4 py-3.5 bg-header flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0"><Building2 size={18} aria-hidden /></span>
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50 leading-none">{ocupadosActiva} de {totalAptosTorre(torreActiva)} ocupados</p>
                                                <p className="mt-1.5 text-lg font-black text-white leading-none">Torre {torreActiva}</p>
                                            </div>
                                        </div>
                                        <div role="tablist" aria-label="Vista" className="flex items-center gap-0.5 bg-white/10 rounded-xl p-1 shrink-0">
                                            {([
                                                { v: 'edificio', label: 'Edificio', Icono: LayoutGrid },
                                                { v: 'lista', label: 'Lista', Icono: List },
                                            ] as const).map(({ v, label, Icono }) => (
                                                <button key={v} role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
                                                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all
                                                        ${vista === v ? 'bg-white text-[#161027] shadow-sm' : 'text-white/70 hover:text-white'}`}>
                                                    <Icono size={13} aria-hidden /> <span className="hidden sm:inline">{label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {vista === 'edificio' ? (
                                        /* Fachada: el piso más alto arriba, la planta baja abajo */
                                        <div className="p-3 sm:p-4 space-y-2.5">
                                            {[...filasActivas].reverse().map(({ piso, aptos }) => (
                                                <div key={piso} className="flex items-stretch gap-2.5 sm:gap-3">
                                                    <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-xl bg-surface-3 text-ink-2">
                                                        <span className="text-[8px] font-bold uppercase tracking-wider text-muted-ink">Piso</span>
                                                        <span className="text-lg font-black leading-none tabular-nums">{piso}</span>
                                                    </div>
                                                    <div className="grid gap-2 flex-1 min-w-0"
                                                        style={{ gridTemplateColumns: `repeat(${columnasDeTorre(torreActiva)}, minmax(0, 1fr))` }}>
                                                        {aptos.map(numero => {
                                                            const apto = aptoData(torreActiva, numero)
                                                            return (
                                                                <VentanaApto key={numero} numero={numero} apto={apto} isAdmin={isAdmin}
                                                                    clickeable={puedeAbrir(apto)}
                                                                    activa={sel?.torre === torreActiva && sel?.numero === numero}
                                                                    onAbrir={() => abrirApto(torreActiva, numero)} />
                                                            )
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        /* Lista por piso */
                                        <div className="divide-y divide-line-soft">
                                            {filasActivas.map(({ piso, aptos }) => (
                                                <div key={piso}>
                                                    <div className="px-4 py-2 bg-surface-2 border-b border-line-soft">
                                                        <span className="text-[11px] font-bold text-muted-ink uppercase tracking-wider">Piso {piso}</span>
                                                    </div>
                                                    <div className="divide-y divide-line-soft">
                                                        {aptos.map(numero => {
                                                            const apto = aptoData(torreActiva, numero)
                                                            return (
                                                                <FilaApto key={numero} torre={torreActiva} numero={numero} apto={apto}
                                                                    vacioTexto={vacioTexto}
                                                                    clickeable={puedeAbrir(apto)}
                                                                    activa={sel?.torre === torreActiva && sel?.numero === numero}
                                                                    onAbrir={() => abrirApto(torreActiva, numero)} />
                                                            )
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}

                            {/* Leyenda */}
                            <div className="flex items-center flex-wrap gap-x-4 gap-y-2 px-4 py-3 border-t border-line-soft bg-surface-2">
                                <span className="flex items-center gap-1.5 text-xs text-muted-ink">
                                    <span className="w-2.5 h-2.5 rounded-full bg-brand inline-block" /> Propietario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-muted-ink">
                                    <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 inline-block" /> Arrendatario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-muted-ink">
                                    <span className="w-2.5 h-2.5 rounded-full bg-surface-3 border border-line inline-block" /> Vacío
                                </span>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 text-xs text-muted-ink ml-auto">
                                        <Lock size={11} /> Vacíos no editables
                                    </span>
                                )}
                            </div>
                        </section>

                        {/* Ficha fija a la derecha (pantallas anchas) */}
                        {esXl && (
                            <aside aria-label="Ficha del apartamento"
                                className="w-[26rem] shrink-0 sticky top-4 self-start max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
                                {ficha ?? (
                                    <div className="flex flex-col items-center justify-center text-center gap-4 px-8 py-20">
                                        <div className="w-20 h-20 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                                            <Home size={34} strokeWidth={1.6} className="text-ember" />
                                        </div>
                                        <div>
                                            <p className="font-black text-ink">Selecciona un apartamento</p>
                                            <p className="text-xs text-muted-ink mt-1">Toca una ventana del edificio o una fila de la lista para ver su ficha</p>
                                        </div>
                                    </div>
                                )}
                            </aside>
                        )}
                    </div>
                </main>
            </div>

            {/* Ficha como hoja: sube desde abajo en celular, entra por la derecha en tablet */}
            {hojaVisible && (
                <>
                    <div onClick={cerrarFicha} aria-hidden className="fixed inset-0 z-[47] bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200" />
                    <aside role="dialog" aria-modal="true" aria-label="Ficha del apartamento"
                        className="sheet-in fixed z-[48] bg-surface flex flex-col overflow-hidden shadow-2xl
                            inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl
                            sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[26rem] sm:rounded-t-none sm:rounded-l-3xl">
                        {ficha}
                    </aside>
                </>
            )}
        </div>
    )
}
