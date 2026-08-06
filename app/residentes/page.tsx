'use client'

import { useState, useEffect } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Trash2, PlusCircle, UserCheck, Eye, Lock } from 'lucide-react'

const TORRES = ['5', '6', '7', '8']
const PISOS = ['1', '2', '3', '4', '5', '6']
const APTOS_POR_PISO = ['01', '02', '03', '04']

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200 dark:border-neutral-700
  focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100 transition-colors`
const inputReadClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-100 dark:border-neutral-800
  bg-gray-50 dark:bg-neutral-800/60 text-gray-700 dark:text-gray-300`
const labelClass = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-1.5"

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilCargado, setPerfilCargado] = useState(false)
    const [modalAbierto, setModalAbierto] = useState(false)
    const [torreActiva, setTorreActiva] = useState('5')
    const [torreSelec, setTorreSelec] = useState('')
    const [aptoSelec, setAptoSelec] = useState('')
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'propietario' })
    const [miembros, setMiembros] = useState<{ nombre: string; telefono: string; tipo: string }[]>([])
    const [guardando, setGuardando] = useState(false)
    const supabase = createClient()

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user) {
                supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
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

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Propietarios" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 fade-in">

                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900 dark:text-gray-100">Propietarios</h1>
                            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                                {isAdmin ? 'Gestiona apartamentos y sus propietarios' : 'Consulta la información'}
                            </p>
                        </div>
                        {perfilCargado && !isAdmin && (
                            <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-neutral-800 text-xs font-medium text-gray-500 dark:text-gray-400 shrink-0">
                                <Eye size={11} /> Solo lectura
                            </span>
                        )}
                    </div>

                    <div className="bg-white dark:bg-neutral-900 rounded-xl sm:rounded-2xl border border-gray-100 dark:border-neutral-800 overflow-hidden">
                        {/* Tabs torres — scroll horizontal en móvil */}
                        <div className="flex border-b border-gray-100 dark:border-neutral-800 overflow-x-auto scrollbar-none">
                            {TORRES.map(t => (
                                <button key={t} onClick={() => setTorreActiva(t)}
                                    className={`px-4 sm:px-6 py-3 sm:py-3.5 text-sm font-semibold whitespace-nowrap transition-colors border-b-2 flex-shrink-0
                    ${torreActiva === t ? 'text-gray-900 dark:text-gray-100 border-gray-900 bg-gray-50 dark:bg-neutral-800/60' : 'text-gray-400 dark:text-gray-500 border-transparent hover:text-gray-600 dark:text-gray-400'}`}>
                                    Torre {t}
                                </button>
                            ))}
                        </div>

                        {/* ── VISTA MÓVIL: lista por piso ── */}
                        <div className="sm:hidden divide-y divide-gray-50">
                            {PISOS.map(piso => (
                                <div key={piso}>
                                    <div className="px-4 py-2 bg-gray-50/80">
                                        <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Piso {piso}</span>
                                    </div>
                                    <div className="divide-y divide-gray-50">
                                        {APTOS_POR_PISO.map(suf => {
                                            const numero = `${piso}${suf}`
                                            const apto = aptoData(torreActiva, numero)
                                            const ocupado = !!apto?.titular_nombre
                                            const clickeable = isAdmin || ocupado
                                            return (
                                                <button key={numero}
                                                    onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                    disabled={!clickeable}
                                                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors
                                                        ${clickeable ? 'active:bg-gray-50 dark:bg-neutral-800/60' : 'opacity-40 cursor-default'}
                                                    `}>
                                                    {/* Número apto */}
                                                    <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border-2
                                                        ${ocupado ? 'border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-500/10' : 'border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900'}`}>
                                                        <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 leading-none">T{torreActiva}</span>
                                                        <span className="text-sm font-black text-gray-800 dark:text-gray-200 leading-tight">{numero}</span>
                                                    </div>
                                                    {/* Info */}
                                                    <div className="flex-1 min-w-0">
                                                        {ocupado ? (
                                                            <>
                                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 leading-tight">{apto.titular_nombre}</p>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {apto.titular_telefono && (
                                                                        <span className="text-xs text-gray-500 dark:text-gray-400">{apto.titular_telefono}</span>
                                                                    )}
                                                                    {apto.titular_tipo && (
                                                                        <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium capitalize
                                                                            ${apto.titular_tipo === 'arrendatario' ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400'}`}>
                                                                            {apto.titular_tipo}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {apto.miembros?.length > 0 && (
                                                                    <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
                                                                        +{apto.miembros.length} familiar{apto.miembros.length > 1 ? 'es' : ''}
                                                                    </p>
                                                                )}
                                                            </>
                                                        ) : (
                                                            <p className="text-sm text-gray-300 dark:text-gray-600">{isAdmin ? 'Vacío — toca para registrar' : 'Sin propietario registrado'}</p>
                                                        )}
                                                    </div>
                                                    {/* Chevron */}
                                                    {clickeable && (
                                                        <svg className="w-4 h-4 text-gray-300 dark:text-gray-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                                        </svg>
                                                    )}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                            <div className="flex items-center gap-3 px-4 py-3 border-t border-gray-100 dark:border-neutral-800">
                                <span className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500">
                                    <span className="w-3 h-3 rounded border-2 border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-500/10 inline-block" /> Ocupado
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500">
                                    <span className="w-3 h-3 rounded border-2 border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 inline-block" /> Vacío
                                </span>
                            </div>
                        </div>

                        {/* ── VISTA DESKTOP: grilla original ── */}
                        <div className="hidden sm:block p-4 lg:p-6">
                            <div className="space-y-3">
                                {PISOS.map(piso => (
                                    <div key={piso} className="flex items-center gap-3">
                                        <div className="w-12 shrink-0 text-center">
                                            <span className="text-xs font-bold text-gray-300 dark:text-gray-600">P{piso}</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2 lg:gap-3 flex-1">
                                            {APTOS_POR_PISO.map(suf => {
                                                const numero = `${piso}${suf}`
                                                const apto = aptoData(torreActiva, numero)
                                                const ocupado = !!apto?.titular_nombre
                                                const clickeable = isAdmin || ocupado
                                                return (
                                                    <button key={numero} onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                        disabled={!clickeable}
                                                        className={`
                                                            rounded-xl border-2 p-3 text-left transition-all
                                                            ${clickeable ? 'hover:scale-[1.02] active:scale-[0.98]' : 'cursor-default opacity-50'}
                                                            ${ocupado ? 'border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-500/10' : isAdmin ? 'border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-gray-200 dark:border-neutral-700' : 'border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900'}
                                                        `}>
                                                        <p className="text-xs font-bold text-gray-400 dark:text-gray-500 mb-1 truncate">
                                                            {torreActiva}{numero}
                                                        </p>
                                                        {ocupado
                                                            ? <>
                                                                <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 leading-tight truncate">{apto.titular_nombre}</p>
                                                                {apto.titular_telefono && (
                                                                    <p className="text-xs text-gray-400 dark:text-gray-500 leading-tight truncate mt-0.5">{apto.titular_telefono}</p>
                                                                )}
                                                            </>
                                                            : <p className="text-xs text-gray-300 dark:text-gray-600">{isAdmin ? 'Vacío' : '—'}</p>
                                                        }
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center flex-wrap gap-3 mt-4 pt-3 border-t border-gray-100 dark:border-neutral-800">
                                <span className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500">
                                    <span className="w-3 h-3 rounded border-2 border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-500/10 inline-block" /> Ocupado
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500">
                                    <span className="w-3 h-3 rounded border-2 border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 inline-block" /> Vacío
                                </span>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 ml-auto">
                                        <Lock size={11} /> Vacíos no editables
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                </main>
            </div>

            {/* Modal */}
            <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
                <DialogContent className="sm:max-w-lg rounded-2xl border-gray-100 dark:border-neutral-800 p-0 overflow-hidden max-h-[92dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100 dark:border-neutral-800">
                        <DialogTitle className="text-base font-semibold">
                            Torre {torreSelec} · Apto {aptoSelec}
                        </DialogTitle>
                        {!isAdmin && <p className="text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-1"><Eye size={11} /> Solo lectura</p>}
                    </DialogHeader>

                    <div className="px-5 py-5 space-y-5">
                        {/* TITULAR */}
                        <div>
                            <p className="text-xs font-bold text-gray-900 dark:text-gray-100 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <UserCheck size={13} /> Titular
                            </p>
                            <div className="space-y-3">
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    {isAdmin
                                        ? <input value={titular.nombre} onChange={e => setTitular({ ...titular, nombre: e.target.value })} placeholder="Nombre" required className={inputClass} />
                                        : <div className={inputReadClass}>{titular.nombre || <span className="text-gray-300 dark:text-gray-600">Sin registro</span>}</div>}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Teléfono</label>
                                        {isAdmin
                                            ? <input value={titular.telefono} onChange={e => setTitular({ ...titular, telefono: e.target.value })} placeholder="300..." type="tel" className={inputClass} />
                                            : <div className={inputReadClass}>
                                                {titular.telefono ? <a href={`tel:${titular.telefono}`} className="text-blue-500">{titular.telefono}</a> : <span className="text-gray-300 dark:text-gray-600">—</span>}
                                            </div>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tipo</label>
                                        {isAdmin
                                            ? <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                                <SelectTrigger className="border-gray-200 dark:border-neutral-700 text-sm h-11 rounded-lg"><SelectValue /></SelectTrigger>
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
                                <p className="text-xs font-bold text-gray-900 dark:text-gray-100 uppercase tracking-wider flex items-center gap-2">
                                    <Users size={13} /> Familiares ({miembros.length})
                                </p>
                                {isAdmin && (
                                    <button type="button" onClick={addFamiliar}
                                        className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:text-gray-100 transition-colors py-1 px-2">
                                        <PlusCircle size={13} /> Añadir
                                    </button>
                                )}
                            </div>

                            {miembros.length === 0
                                ? <p className="text-xs text-gray-300 dark:text-gray-600 py-2">Sin familiares registrados</p>
                                : (
                                    <div className="space-y-2.5">
                                        {miembros.map((m, i) => (
                                            <div key={i} className="rounded-xl border border-gray-100 dark:border-neutral-800 p-3 space-y-2">
                                                {isAdmin ? (
                                                    <>
                                                        <div className="flex gap-2 items-center min-w-0">
                                                            <input value={m.nombre} onChange={e => updateFamiliar(i, 'nombre', e.target.value)}
                                                                placeholder="Nombre completo" className={`${inputClass} flex-1 min-w-0`} />
                                                            <button type="button" onClick={() => removeFamiliar(i)}
                                                                className="p-2.5 text-gray-300 dark:text-gray-600 hover:text-red-400 transition-colors shrink-0">
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <input value={m.telefono} onChange={e => updateFamiliar(i, 'telefono', e.target.value)}
                                                                placeholder="Tel. (opcional)" type="tel" className={inputClass} />
                                                            <select value={m.tipo || 'propietario'} onChange={e => updateFamiliar(i, 'tipo', e.target.value)}
                                                                className={`${inputClass} bg-white dark:bg-neutral-900`}>
                                                                <option value="propietario">Propietario</option>
                                                                <option value="arrendatario">Arrendatario</option>
                                                            </select>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 truncate">{m.nombre || '—'}</span>
                                                            <span className="text-xs px-2 py-0.5 rounded-md bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400 capitalize shrink-0">{m.tipo || 'propietario'}</span>
                                                        </div>
                                                        {m.telefono
                                                            ? <a href={`tel:${m.telefono}`} className="text-xs text-blue-500">{m.telefono}</a>
                                                            : <span className="text-xs text-gray-300 dark:text-gray-600">Sin teléfono</span>}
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
                                        className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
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
                                className="w-full py-3 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                                Cerrar
                            </button>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}