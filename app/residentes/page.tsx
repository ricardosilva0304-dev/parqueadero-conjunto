'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Phone, Trash2, PlusCircle, UserCheck, Eye, Lock } from 'lucide-react'

const TORRES = ['5', '6', '7', '8']
const PISOS = ['6', '5', '4', '3', '2', '1']
const APTOS_POR_PISO = ['01', '02', '03', '04']

const inputClass = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const inputReadClass = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-100
  bg-gray-50 text-gray-700 cursor-default select-text`
const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [isAdmin, setIsAdmin] = useState(false)
    const [perfilCargado, setPerfilCargado] = useState(false)
    const [modalAbierto, setModalAbierto] = useState(false)
    const [torreActiva, setTorreActiva] = useState('5')
    const [torreSelec, setTorreSelec] = useState('')
    const [aptoSelec, setAptoSelec] = useState('')
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'propietario' })
    const [miembros, setMiembros] = useState<{ nombre: string, telefono: string, tipo: string }[]>([])
    const [guardando, setGuardando] = useState(false)
    const supabase = createClient()

    useEffect(() => {
        // Cargar perfil primero con getSession (no async race)
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user) {
                supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
                    .then(({ data }) => {
                        setIsAdmin(data?.rol === 'admin')
                        setPerfilCargado(true)
                    })
            } else {
                setPerfilCargado(true)
            }
        })

        // Cargar y suscribir apartamentos en tiempo real
        const fetchAptos = async () => {
            const { data } = await supabase.from('apartamentos').select('*')
            if (data) setApartamentosBD(data)
        }
        fetchAptos()

        const ch = supabase.channel('aptos_realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'apartamentos' }, fetchAptos)
            .subscribe()

        return () => { supabase.removeChannel(ch) }
    }, [])

    const abrirApto = (torre: string, numero: string) => {
        const data = apartamentosBD.find(a => a.torre === torre && a.numero === numero)
        setTorreSelec(torre)
        setAptoSelec(numero)
        if (data) {
            setTitular({ nombre: data.titular_nombre || '', telefono: data.titular_telefono || '', tipo: data.titular_tipo || 'propietario' })
            setMiembros(data.miembros || [])
        } else {
            if (!isAdmin) return // vigilante no puede abrir vacíos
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
        } catch (err: any) {
            alert(err.message || 'Error al guardar')
        } finally { setGuardando(false) }
    }

    const addFamiliar = () => setMiembros([...miembros, { nombre: '', telefono: '', tipo: 'propietario' }])
    const removeFamiliar = (i: number) => setMiembros(miembros.filter((_, idx) => idx !== i))
    const updateFamiliar = (i: number, campo: 'nombre' | 'telefono' | 'tipo', v: string) => {
        const n = [...miembros]; n[i][campo] = v; setMiembros(n)
    }

    const aptoData = (torre: string, numero: string) =>
        apartamentosBD.find(a => a.torre === torre && a.numero === numero)

    return (
        <div className="app-layout">
            <Sidebar />
            <div className="main-content">
                <div className="topbar" />
                <main className="p-4 sm:p-6 lg:p-8 space-y-6 fade-in">

                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Directorio de propietarios</h1>
                            <p className="text-sm text-gray-500 mt-0.5">
                                {isAdmin ? 'Gestiona apartamentos y sus propietarios' : 'Consulta la información de propietarios'}
                            </p>
                        </div>
                        {perfilCargado && !isAdmin && (
                            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-xs font-medium text-gray-500 shrink-0">
                                <Eye size={12} /> Solo lectura
                            </span>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                        {/* Tabs torres */}
                        <div className="flex border-b border-gray-100 overflow-x-auto">
                            {TORRES.map(t => (
                                <button
                                    key={t}
                                    onClick={() => setTorreActiva(t)}
                                    className={`px-5 py-3.5 text-sm font-semibold whitespace-nowrap transition-colors border-b-2
                    ${torreActiva === t
                                            ? 'text-gray-900 border-gray-900 bg-gray-50'
                                            : 'text-gray-400 border-transparent hover:text-gray-600'
                                        }`}
                                >
                                    Torre {t}
                                </button>
                            ))}
                        </div>

                        <div className="p-4 sm:p-6">
                            <div className="space-y-3">
                                {PISOS.map(piso => (
                                    <div key={piso} className="flex items-center gap-3">
                                        <div className="w-12 sm:w-14 shrink-0 text-center">
                                            <span className="text-xs font-bold text-gray-300 uppercase">P{piso}</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2 sm:gap-3 flex-1">
                                            {APTOS_POR_PISO.map(suf => {
                                                const numero = `${piso}${suf}`
                                                const apto = aptoData(torreActiva, numero)
                                                const ocupado = !!apto?.titular_nombre
                                                const clickeable = isAdmin || ocupado

                                                return (
                                                    <button
                                                        key={numero}
                                                        onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                        disabled={!clickeable}
                                                        className={`
                              rounded-xl border-2 p-3 text-left transition-all
                              ${clickeable ? 'hover:scale-[1.02] active:scale-[0.98] cursor-pointer' : 'cursor-default opacity-50'}
                              ${ocupado
                                                                ? 'border-blue-200 bg-blue-50'
                                                                : isAdmin
                                                                    ? 'border-gray-100 bg-white hover:border-gray-200'
                                                                    : 'border-gray-100 bg-white'
                                                            }
                            `}
                                                    >
                                                        <p className="text-xs font-bold text-gray-400 mb-1">{torreActiva}{numero}</p>
                                                        {ocupado ? (
                                                            <p className="text-xs font-semibold text-gray-700 leading-tight truncate">{apto.titular_nombre}</p>
                                                        ) : (
                                                            <p className="text-xs text-gray-300">{isAdmin ? 'Vacío' : '—'}</p>
                                                        )}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="flex items-center gap-4 mt-5 pt-4 border-t border-gray-100">
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-3 h-3 rounded border-2 border-blue-200 bg-blue-50 inline-block" /> Ocupado
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <span className="w-3 h-3 rounded border-2 border-gray-100 bg-white inline-block" /> Vacío
                                </span>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400 ml-auto">
                                        <Lock size={11} /> Los apartamentos vacíos no son editables
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                </main>
            </div>

            {/* Modal */}
            <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
                <DialogContent className="sm:max-w-lg rounded-2xl border-gray-100 p-0 overflow-hidden max-h-[90dvh] overflow-y-auto">
                    <DialogHeader className="px-6 pt-6 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-semibold">
                            Torre {torreSelec} · Apto {torreSelec}{aptoSelec}
                        </DialogTitle>
                        {!isAdmin && (
                            <p className="text-xs text-gray-400 flex items-center gap-1 mt-1">
                                <Eye size={11} /> Modo consulta — solo lectura
                            </p>
                        )}
                    </DialogHeader>

                    <div className="px-6 py-5 space-y-5">
                        {/* TITULAR */}
                        <div>
                            <p className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <UserCheck size={13} /> Titular
                            </p>
                            <div className="space-y-3">
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    {isAdmin ? (
                                        <input value={titular.nombre}
                                            onChange={e => setTitular({ ...titular, nombre: e.target.value })}
                                            placeholder="Nombre del titular" required className={inputClass} />
                                    ) : (
                                        <div className={inputReadClass}>{titular.nombre || <span className="text-gray-300">Sin registro</span>}</div>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Teléfono</label>
                                        {isAdmin ? (
                                            <input value={titular.telefono}
                                                onChange={e => setTitular({ ...titular, telefono: e.target.value })}
                                                placeholder="300..." type="tel" className={inputClass} />
                                        ) : (
                                            <div className={inputReadClass}>
                                                {titular.telefono
                                                    ? <a href={`tel:${titular.telefono}`} className="text-blue-500 hover:underline">{titular.telefono}</a>
                                                    : <span className="text-gray-300">—</span>}
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tipo</label>
                                        {isAdmin ? (
                                            <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                                <SelectTrigger className="border-gray-200 text-sm h-10 rounded-lg"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="propietario">Propietario</SelectItem>
                                                    <SelectItem value="arrendatario">Arrendatario</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <div className={`${inputReadClass} capitalize`}>{titular.tipo}</div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* FAMILIARES */}
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                                    <Users size={13} /> Familiares
                                    <span className="text-gray-300 font-normal normal-case tracking-normal">({miembros.length})</span>
                                </p>
                                {isAdmin && (
                                    <button type="button" onClick={addFamiliar}
                                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 transition-colors">
                                        <PlusCircle size={13} /> Añadir
                                    </button>
                                )}
                            </div>

                            {miembros.length === 0 ? (
                                <p className="text-xs text-gray-300 py-2">Sin familiares registrados</p>
                            ) : (
                                <div className="space-y-3">
                                    {miembros.map((m, i) => (
                                        <div key={i} className="rounded-xl border border-gray-100 p-3 space-y-2">
                                            {isAdmin ? (
                                                <>
                                                    {/* Fila 1: nombre + botón eliminar */}
                                                    <div className="flex gap-2 items-center min-w-0">
                                                        <input value={m.nombre} onChange={e => updateFamiliar(i, 'nombre', e.target.value)}
                                                            placeholder="Nombre completo" className={`${inputClass} flex-1 min-w-0`} />
                                                        <button type="button" onClick={() => removeFamiliar(i)}
                                                            className="p-2 text-gray-300 hover:text-red-400 transition-colors shrink-0">
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                    {/* Fila 2: teléfono (opcional) + tipo */}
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
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-sm font-semibold text-gray-800 truncate">{m.nombre || '—'}</span>
                                                        <span className="text-xs px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 capitalize shrink-0">
                                                            {m.tipo || 'propietario'}
                                                        </span>
                                                    </div>
                                                    {m.telefono
                                                        ? <a href={`tel:${m.telefono}`} className="text-xs text-blue-500 hover:underline">{m.telefono}</a>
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
                                <div className="flex gap-3 pt-1">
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