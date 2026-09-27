'use client'

import { useState, useEffect, useRef } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Trash2, PlusCircle, UserCheck, Eye, Lock, Search, Home, ChevronRight, Building2 } from 'lucide-react'

const TORRES = ['5', '6', '7', '8']
const PISOS = ['1', '2', '3', '4', '5', '6']
const APTOS_POR_PISO = ['01', '02', '03', '04']

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const inputReadClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-100
  bg-gray-50 text-gray-700`
const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilCargado, setPerfilCargado] = useState(false)
    const [modalAbierto, setModalAbierto] = useState(false)
    const [torreActiva, setTorreActiva] = useState('5')
    const [busqueda, setBusqueda] = useState('')
    const [torreSelec, setTorreSelec] = useState('')
    const [aptoSelec, setAptoSelec] = useState('')
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'propietario' })
    const [miembros, setMiembros] = useState<{ nombre: string; telefono: string; tipo: string }[]>([])
    const [guardando, setGuardando] = useState(false)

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

    const abrirApto = (torre: string, numero: string) => {
        const data = apartamentosBD.find(a => a.torre === torre && a.numero === numero)
        setTorreSelec(torre); setAptoSelec(numero)
        if (data) {
            setTitular({ nombre: data.titular_nombre || '', telefono: data.titular_telefono || '', tipo: data.titular_tipo || 'propietario' })
            setMiembros((data.miembros || []).map((m: any) => ({ nombre: m.nombre || '', telefono: m.telefono || '', tipo: m.tipo || 'propietario' })))
        } else {
            if (!isAdmin) return
            setTitular({ nombre: '', telefono: '', tipo: 'propietario' })
            setMiembros([])
        }
        setModalAbierto(true)
    }

    const handleGuardar = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAdmin) return
        setGuardando(true)
        try {
            await guardarApartamento({ torre: torreSelec, numero: aptoSelec, titular_nombre: titular.nombre, titular_telefono: titular.telefono, titular_tipo: titular.tipo, miembros })
            setModalAbierto(false)
        } catch (err: any) { alert(err.message || 'Error al guardar') }
        finally { setGuardando(false) }
    }

    const addFamiliar = () => setMiembros([...miembros, { nombre: '', telefono: '', tipo: 'propietario' }])
    const removeFamiliar = (i: number) => setMiembros(miembros.filter((_, idx) => idx !== i))
    const updateFamiliar = (i: number, campo: 'nombre' | 'telefono' | 'tipo', v: string) => {
        const n = [...miembros]; n[i][campo] = v; setMiembros(n)
    }

    const aptoData = (t: string, n: string) => apartamentosBD.find(a => a.torre === t && a.numero === n)

    // Coincide con la búsqueda (por nombre del titular o número de apto).
    // Los apartamentos que no coinciden se atenúan en vez de ocultarse,
    // para no romper la disposición física de la grilla.
    const coincideBusqueda = (numero: string, apto: any) => {
        if (!busqueda.trim()) return true
        const q = busqueda.trim().toLowerCase()
        return numero.includes(q) || (apto?.titular_nombre || '').toLowerCase().includes(q)
    }

    // Estadísticas globales (todas las torres)
    const totalAptos = TORRES.length * PISOS.length * APTOS_POR_PISO.length
    const totalOcupados = apartamentosBD.filter(a => a.titular_nombre).length
    const totalArrendatarios = apartamentosBD.filter(a => a.titular_tipo === 'arrendatario' && a.titular_nombre).length
    const totalVacios = totalAptos - totalOcupados
    const ocupadosPorTorre = (t: string) => apartamentosBD.filter(a => a.torre === t && a.titular_nombre).length

    return (
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Propietarios" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 pb-24 lg:pb-8 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900">Propietarios</h1>
                            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                                {isAdmin ? 'Gestiona apartamentos y sus propietarios' : 'Consulta la información de los apartamentos'}
                            </p>
                        </div>
                        {perfilCargado && !isAdmin && (
                            <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 text-xs font-bold text-gray-500 uppercase tracking-wide w-fit">
                                <Eye size={11} /> Solo lectura
                            </span>
                        )}
                    </div>

                    {/* Stats globales */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-3 sm:max-w-lg">
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-blue-50 flex items-center justify-center shrink-0">
                                    <Building2 size={10} className="text-blue-500" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Ocupados</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-gray-900 leading-none">{totalOcupados}<span className="text-gray-300 font-bold text-xs">/{totalAptos}</span></p>
                        </div>
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-violet-50 flex items-center justify-center shrink-0">
                                    <UserCheck size={10} className="text-violet-500" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Arrendatarios</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-gray-900 leading-none">{totalArrendatarios}</p>
                        </div>
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
                                    <Home size={10} className="text-gray-400" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Vacíos</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-gray-900 leading-none">{totalVacios}</p>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                        {/* Tabs de torre (segmentadas) + búsqueda */}
                        <div className="p-3 sm:p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                            <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1 overflow-x-auto scrollbar-none shrink-0">
                                {TORRES.map(t => (
                                    <button key={t} onClick={() => setTorreActiva(t)}
                                        className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors shrink-0
                                            ${torreActiva === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>
                                        Torre {t}
                                        <span className={`ml-1.5 text-[10px] font-semibold ${torreActiva === t ? 'text-gray-400' : 'text-gray-300'}`}>
                                            {ocupadosPorTorre(t)}/{PISOS.length * APTOS_POR_PISO.length}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none" />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar por nombre o apto…"
                                    className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-gray-200 bg-white
                                        focus:outline-none focus:border-gray-400 placeholder:text-gray-300 text-gray-900 transition-colors"
                                />
                            </div>
                        </div>

                        {/* ── VISTA MÓVIL: lista por piso ── */}
                        <div className="sm:hidden divide-y divide-gray-50">
                            {PISOS.map(piso => (
                                <div key={piso}>
                                    <div className="px-4 py-2 bg-gray-50/80">
                                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Piso {piso}</span>
                                    </div>
                                    <div className="divide-y divide-gray-50">
                                        {APTOS_POR_PISO.map(suf => {
                                            const numero = `${piso}${suf}`
                                            const apto = aptoData(torreActiva, numero)
                                            const ocupado = !!apto?.titular_nombre
                                            const arrendatario = apto?.titular_tipo === 'arrendatario'
                                            const clickeable = isAdmin || ocupado
                                            const coincide = coincideBusqueda(numero, apto)
                                            return (
                                                <button key={numero}
                                                    onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                    disabled={!clickeable}
                                                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-all
                                                        ${clickeable ? 'active:bg-gray-50' : 'opacity-40 cursor-default'}
                                                        ${!coincide ? 'opacity-25' : ''}
                                                    `}>
                                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-xs font-black
                                                        ${ocupado
                                                            ? arrendatario ? 'bg-violet-500 text-white' : 'bg-blue-500 text-white'
                                                            : 'bg-gray-100 text-gray-300'}`}>
                                                        {ocupado ? (apto.titular_nombre?.charAt(0)?.toUpperCase() || '?') : <Home size={16} />}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5 mb-0.5">
                                                            <span className="text-[10px] font-bold text-gray-300 shrink-0">T{torreActiva} · {numero}</span>
                                                            {arrendatario && (
                                                                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-600 font-bold uppercase tracking-wide shrink-0">
                                                                    Arrendatario
                                                                </span>
                                                            )}
                                                        </div>
                                                        {ocupado ? (
                                                            <>
                                                                <p className="text-sm font-bold text-gray-900 leading-tight truncate">{apto.titular_nombre}</p>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {apto.titular_telefono && (
                                                                        <span className="text-xs text-gray-400">{apto.titular_telefono}</span>
                                                                    )}
                                                                    {apto.miembros?.length > 0 && (
                                                                        <span className="text-[11px] text-gray-300">
                                                                            +{apto.miembros.length} familiar{apto.miembros.length > 1 ? 'es' : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <p className="text-sm text-gray-300">{isAdmin ? 'Vacío — toca para registrar' : 'Sin propietario registrado'}</p>
                                                        )}
                                                    </div>
                                                    {clickeable && <ChevronRight size={16} className="text-gray-300 shrink-0" />}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                            <div className="flex items-center flex-wrap gap-3 px-4 py-3 border-t border-gray-100">
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Propietario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-violet-500 inline-block" /> Arrendatario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-gray-200 inline-block" /> Vacío
                                </span>
                            </div>
                        </div>

                        {/* ── VISTA DESKTOP: grilla ── */}
                        <div className="hidden sm:block p-4 lg:p-6">
                            <div className="space-y-3">
                                {PISOS.map(piso => (
                                    <div key={piso} className="flex items-center gap-3">
                                        <div className="w-12 shrink-0 text-center">
                                            <span className="text-xs font-bold text-gray-300">P{piso}</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2 lg:gap-3 flex-1">
                                            {APTOS_POR_PISO.map(suf => {
                                                const numero = `${piso}${suf}`
                                                const apto = aptoData(torreActiva, numero)
                                                const ocupado = !!apto?.titular_nombre
                                                const arrendatario = apto?.titular_tipo === 'arrendatario'
                                                const clickeable = isAdmin || ocupado
                                                const coincide = coincideBusqueda(numero, apto)
                                                return (
                                                    <button key={numero} onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                        disabled={!clickeable}
                                                        className={`
                                                            relative rounded-2xl border p-3 text-left transition-all
                                                            ${clickeable ? 'hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98]' : 'cursor-default opacity-50'}
                                                            ${!coincide ? 'opacity-20' : ''}
                                                            ${ocupado ? 'bg-white border-gray-200' : 'bg-gray-50/60 border-gray-100'}
                                                        `}>
                                                        <div className="flex items-center gap-2 mb-2">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[10px] font-black
                                                                ${ocupado
                                                                    ? arrendatario ? 'bg-violet-500 text-white' : 'bg-blue-500 text-white'
                                                                    : 'bg-gray-100 text-gray-300'}`}>
                                                                {ocupado ? (apto.titular_nombre?.charAt(0)?.toUpperCase() || '?') : <Home size={13} />}
                                                            </div>
                                                            <p className="text-[11px] font-bold text-gray-400 truncate">{torreActiva}{numero}</p>
                                                        </div>
                                                        {ocupado
                                                            ? <>
                                                                <p className="text-xs font-bold text-gray-800 leading-tight truncate">{apto.titular_nombre}</p>
                                                                {apto.titular_telefono && (
                                                                    <p className="text-[11px] text-gray-400 leading-tight truncate mt-0.5">{apto.titular_telefono}</p>
                                                                )}
                                                                {arrendatario && (
                                                                    <span className="inline-block mt-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-600 uppercase tracking-wide">
                                                                        Arrendatario
                                                                    </span>
                                                                )}
                                                            </>
                                                            : <p className="text-xs text-gray-300">{isAdmin ? 'Vacío' : '—'}</p>
                                                        }
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center flex-wrap gap-3 mt-4 pt-3 border-t border-gray-100">
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Propietario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-violet-500 inline-block" /> Arrendatario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-gray-200 inline-block" /> Vacío
                                </span>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400 ml-auto">
                                        <Lock size={11} /> Vacíos no editables
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                </main>
            </div>

            {/* Modal ficha de apartamento */}
            <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
                <DialogContent className="sm:max-w-lg rounded-2xl border-gray-100 p-0 overflow-hidden max-h-[92dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-black
                                ${titular.nombre
                                    ? titular.tipo === 'arrendatario' ? 'bg-violet-500 text-white' : 'bg-blue-500 text-white'
                                    : 'bg-gray-100 text-gray-300'}`}>
                                {titular.nombre ? titular.nombre.charAt(0).toUpperCase() : <Home size={16} />}
                            </div>
                            <DialogTitle className="text-base font-semibold">
                                Torre {torreSelec} · Apto {aptoSelec}
                            </DialogTitle>
                        </div>
                        {!isAdmin && <p className="text-xs text-gray-400 flex items-center gap-1 mt-2"><Eye size={11} /> Solo lectura</p>}
                    </DialogHeader>

                    <div className="px-5 py-5 space-y-5">
                        {/* TITULAR */}
                        <div>
                            <p className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <UserCheck size={13} /> Titular
                            </p>
                            <div className="space-y-3">
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    {isAdmin
                                        ? <input value={titular.nombre} onChange={e => setTitular({ ...titular, nombre: e.target.value })} placeholder="Nombre" required className={inputClass} />
                                        : <div className={inputReadClass}>{titular.nombre || <span className="text-gray-300">Sin registro</span>}</div>}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Teléfono</label>
                                        {isAdmin
                                            ? <input value={titular.telefono} onChange={e => setTitular({ ...titular, telefono: e.target.value })} placeholder="300..." type="tel" className={inputClass} />
                                            : <div className={inputReadClass}>
                                                {titular.telefono ? <a href={`tel:${titular.telefono}`} className="text-blue-500">{titular.telefono}</a> : <span className="text-gray-300">—</span>}
                                            </div>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tipo</label>
                                        {isAdmin
                                            ? <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                                <SelectTrigger className="border-gray-200 text-sm h-11 rounded-lg"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="propietario">Propietario</SelectItem>
                                                    <SelectItem value="arrendatario">Arrendatario</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            : <div className={`${inputReadClass} capitalize`}>{titular.tipo}</div>}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* FAMILIARES */}
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                                    <Users size={13} /> Familiares ({miembros.length})
                                </p>
                                {isAdmin && (
                                    <button type="button" onClick={addFamiliar}
                                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 transition-colors py-1 px-2">
                                        <PlusCircle size={13} /> Añadir
                                    </button>
                                )}
                            </div>

                            {miembros.length === 0
                                ? <p className="text-xs text-gray-300 py-2">Sin familiares registrados</p>
                                : (
                                    <div className="space-y-2.5">
                                        {miembros.map((m, i) => (
                                            <div key={i} className="rounded-xl border border-gray-100 p-3 space-y-2">
                                                {isAdmin ? (
                                                    <>
                                                        <div className="flex gap-2 items-center min-w-0">
                                                            <input value={m.nombre} onChange={e => updateFamiliar(i, 'nombre', e.target.value)}
                                                                placeholder="Nombre completo" className={`${inputClass} flex-1 min-w-0`} />
                                                            <button type="button" onClick={() => removeFamiliar(i)}
                                                                className="p-2.5 text-gray-300 hover:text-red-400 transition-colors shrink-0">
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <input value={m.telefono} onChange={e => updateFamiliar(i, 'telefono', e.target.value)}
                                                                placeholder="Tel. (opcional)" type="tel" className={inputClass} />
                                                            <select value={m.tipo || 'propietario'} onChange={e => updateFamiliar(i, 'tipo', e.target.value)}
                                                                className={`${inputClass} bg-white`}>
                                                                <option value="propietario">Propietario</option>
                                                                <option value="arrendatario">Arrendatario</option>
                                                            </select>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-sm font-semibold text-gray-800 truncate">{m.nombre || '—'}</span>
                                                            <span className="text-xs px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 capitalize shrink-0">{m.tipo || 'propietario'}</span>
                                                        </div>
                                                        {m.telefono
                                                            ? <a href={`tel:${m.telefono}`} className="text-xs text-blue-500">{m.telefono}</a>
                                                            : <span className="text-xs text-gray-300">Sin teléfono</span>}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                        </div>

                        {/* Botones */}
                        {isAdmin ? (
                            <form onSubmit={handleGuardar}>
                                <div className="flex gap-3">
                                    <button type="button" onClick={() => setModalAbierto(false)}
                                        className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                        Cancelar
                                    </button>
                                    <button type="submit" disabled={guardando}
                                        className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                        {guardando ? 'Guardando...' : 'Guardar'}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <button onClick={() => setModalAbierto(false)}
                                className="w-full py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                Cerrar
                            </button>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}