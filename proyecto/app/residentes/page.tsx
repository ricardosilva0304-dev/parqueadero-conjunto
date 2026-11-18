'use client'

import { useState, useEffect, useRef } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Trash2, PlusCircle, UserCheck, Eye, Lock, Search, Home, ChevronRight, Building2 } from 'lucide-react'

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

// ── Paleta compartida con el Sidebar y Accesos ─────────────────
// tinta violeta #1c1630 / #161027 · caléndula #ffb020 → #ff7a2f ·
// arrendatario en fucsia (mismo tono que el badge "admin" del sidebar).
const inputClass = `w-full px-3 py-3 text-sm rounded-xl border border-[#e8e3f2]
  focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 bg-white placeholder:text-[#b3aac8] text-[#1c1630] transition-all`
const inputReadClass = `w-full px-3 py-3 text-sm rounded-xl border border-[#eee9f6]
  bg-[#faf8fd] text-[#5b4a8a]`
const labelClass = "block text-xs font-bold text-[#8a80a6] uppercase tracking-widest mb-1.5"

// Colores por rol de ocupante — propietario en caléndula (marca), arrendatario
// en fucsia (mismo tono que el badge "admin" del sidebar), vacío en gris violeta.
function colorOcupante(ocupado: boolean, arrendatario: boolean) {
    if (!ocupado) return 'bg-[#f4f1f9] text-[#b3aac8]'
    return arrendatario
        ? 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white'
        : 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] text-[#2a1600]'
}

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
    const totalAptos = TORRES.reduce((n, t) => n + totalAptosTorre(t), 0)
    const filasActivas = filasDeTorre(torreActiva)
    const totalOcupados = apartamentosBD.filter(a => a.titular_nombre).length
    const totalArrendatarios = apartamentosBD.filter(a => a.titular_tipo === 'arrendatario' && a.titular_nombre).length
    const totalVacios = totalAptos - totalOcupados
    const ocupadosPorTorre = (t: string) => apartamentosBD.filter(a => a.torre === t && a.titular_nombre).length

    return (
        <div className="min-h-dvh bg-[#f4f1f9]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Propietarios" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 pb-24 lg:pb-8 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                                <Users size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                            </span>
                            <div className="min-w-0">
                                <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-[#1c1630] leading-tight">Propietarios</h1>
                                <p className="text-xs sm:text-sm text-[#8a80a6] mt-0.5">
                                    {isAdmin ? 'Gestiona apartamentos y sus propietarios' : 'Consulta la información de los apartamentos'}
                                </p>
                            </div>
                        </div>
                        {perfilCargado && !isAdmin && (
                            <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#f4f1f9] border border-[#e8e3f2] text-xs font-bold text-[#5b4a8a] uppercase tracking-wide w-fit shrink-0">
                                <Eye size={11} /> Solo lectura
                            </span>
                        )}
                    </div>

                    {/* Stats globales */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-3 sm:max-w-lg">
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/10 flex items-center justify-center shrink-0">
                                    <Building2 size={10} className="text-[#c2600a]" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">Ocupados</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-[#1c1630] leading-none tabular-nums">{totalOcupados}<span className="text-[#c3bbd9] font-bold text-xs">/{totalAptos}</span></p>
                        </div>
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-fuchsia-50 flex items-center justify-center shrink-0">
                                    <UserCheck size={10} className="text-fuchsia-500" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">Arrendatarios</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-[#1c1630] leading-none tabular-nums">{totalArrendatarios}</p>
                        </div>
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1">
                                <div className="w-5 h-5 rounded-md bg-[#f4f1f9] flex items-center justify-center shrink-0">
                                    <Home size={10} className="text-[#b3aac8]" />
                                </div>
                                <p className="text-[8px] sm:text-[9px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">Vacíos</p>
                            </div>
                            <p className="text-sm sm:text-base font-black text-[#1c1630] leading-none tabular-nums">{totalVacios}</p>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl sm:rounded-2xl border border-[#e8e3f2] shadow-[0_22px_44px_-32px_rgba(28,22,48,0.35)] overflow-hidden">
                        {/* Tabs de torre (segmentadas) + búsqueda */}
                        <div className="p-3 sm:p-4 border-b border-[#efeaf7] flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                            <div className="flex items-center gap-1 bg-[#f4f1f9] rounded-xl p-1 overflow-x-auto scrollbar-none shrink-0">
                                {TORRES.map(t => (
                                    <button key={t} onClick={() => setTorreActiva(t)}
                                        className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all shrink-0
                                            ${torreActiva === t ? 'bg-[#161027] text-white shadow-sm' : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                                        Torre {t}
                                        <span className={`ml-1.5 text-[10px] font-semibold ${torreActiva === t ? 'text-[#ffb020]' : 'text-[#b3aac8]'}`}>
                                            {ocupadosPorTorre(t)}/{totalAptosTorre(t)}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#b3aac8] pointer-events-none" />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar por nombre o apto…"
                                    className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-[#e8e3f2] bg-white
                                        focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 placeholder:text-[#b3aac8] text-[#1c1630] transition-all"
                                />
                            </div>
                        </div>

                        {/* ── VISTA MÓVIL: lista por piso ── */}
                        <div className="sm:hidden divide-y divide-[#f0ecf8]">
                            {filasActivas.map(({ piso, aptos }) => (
                                <div key={piso}>
                                    <div className="px-4 py-2 bg-[#faf8fd]">
                                        <span className="text-[11px] font-bold text-[#8a80a6] uppercase tracking-wider">Piso {piso}</span>
                                    </div>
                                    <div className="divide-y divide-[#f0ecf8]">
                                        {aptos.map(numero => {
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
                                                        ${clickeable ? 'active:bg-[#faf8fd]' : 'opacity-40 cursor-default'}
                                                        ${!coincide ? 'opacity-25' : ''}
                                                    `}>
                                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-xs font-black ${colorOcupante(ocupado, arrendatario)}`}>
                                                        {ocupado ? (apto.titular_nombre?.charAt(0)?.toUpperCase() || '?') : <Home size={16} />}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5 mb-0.5">
                                                            <span className="text-[10px] font-bold text-[#b3aac8] shrink-0">T{torreActiva} · {numero}</span>
                                                            {arrendatario && (
                                                                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-fuchsia-50 text-fuchsia-600 font-bold uppercase tracking-wide shrink-0">
                                                                    Arrendatario
                                                                </span>
                                                            )}
                                                        </div>
                                                        {ocupado ? (
                                                            <>
                                                                <p className="text-sm font-bold text-[#1c1630] leading-tight truncate">{apto.titular_nombre}</p>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {apto.titular_telefono && (
                                                                        <span className="text-xs text-[#8a80a6]">{apto.titular_telefono}</span>
                                                                    )}
                                                                    {apto.miembros?.length > 0 && (
                                                                        <span className="text-[11px] text-[#b3aac8]">
                                                                            +{apto.miembros.length} familiar{apto.miembros.length > 1 ? 'es' : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <p className="text-sm text-[#b3aac8]">{isAdmin ? 'Vacío — toca para registrar' : 'Sin propietario registrado'}</p>
                                                        )}
                                                    </div>
                                                    {clickeable && <ChevronRight size={16} className="text-[#c3bbd9] shrink-0" />}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                            <div className="flex items-center flex-wrap gap-3 px-4 py-3 border-t border-[#efeaf7]">
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] inline-block" /> Propietario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 inline-block" /> Arrendatario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#e6e0f2] inline-block" /> Vacío
                                </span>
                            </div>
                        </div>

                        {/* ── VISTA DESKTOP: grilla ── */}
                        <div className="hidden sm:block p-4 lg:p-6">
                            <div className="space-y-3">
                                {filasActivas.map(({ piso, aptos }) => (
                                    <div key={piso} className="flex items-center gap-3">
                                        <div className="w-12 shrink-0 text-center">
                                            <span className="text-xs font-bold text-[#c3bbd9]">P{piso}</span>
                                        </div>
                                        <div className="grid gap-2 lg:gap-3 flex-1"
                                            style={{ gridTemplateColumns: `repeat(${columnasDeTorre(torreActiva)}, minmax(0, 1fr))` }}>
                                            {aptos.map(numero => {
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
                                                            ${clickeable ? 'hover:shadow-[0_14px_28px_-18px_rgba(28,22,48,0.4)] hover:border-[#ffcf7a] hover:-translate-y-0.5 active:scale-[0.98]' : 'cursor-default opacity-50'}
                                                            ${!coincide ? 'opacity-20' : ''}
                                                            ${ocupado ? 'bg-white border-[#e8e3f2]' : 'bg-[#faf8fd] border-[#eee9f6]'}
                                                        `}>
                                                        <div className="flex items-center gap-2 mb-2">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[10px] font-black ${colorOcupante(ocupado, arrendatario)}`}>
                                                                {ocupado ? (apto.titular_nombre?.charAt(0)?.toUpperCase() || '?') : <Home size={13} />}
                                                            </div>
                                                            <p className="text-[11px] font-bold text-[#b3aac8] truncate">{torreActiva}{numero}</p>
                                                        </div>
                                                        {ocupado
                                                            ? <>
                                                                <p className="text-xs font-bold text-[#1c1630] leading-tight truncate">{apto.titular_nombre}</p>
                                                                {apto.titular_telefono && (
                                                                    <p className="text-[11px] text-[#8a80a6] leading-tight truncate mt-0.5">{apto.titular_telefono}</p>
                                                                )}
                                                                {arrendatario && (
                                                                    <span className="inline-block mt-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-fuchsia-50 text-fuchsia-600 uppercase tracking-wide">
                                                                        Arrendatario
                                                                    </span>
                                                                )}
                                                            </>
                                                            : <p className="text-xs text-[#c3bbd9]">{isAdmin ? 'Vacío' : '—'}</p>
                                                        }
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center flex-wrap gap-3 mt-4 pt-3 border-t border-[#efeaf7]">
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] inline-block" /> Propietario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 inline-block" /> Arrendatario
                                </span>
                                <span className="flex items-center gap-1.5 text-xs text-[#8a80a6]">
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#e6e0f2] inline-block" /> Vacío
                                </span>
                                {perfilCargado && !isAdmin && (
                                    <span className="flex items-center gap-1.5 text-xs text-[#8a80a6] ml-auto">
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
                <DialogContent closeTone="light" className="sm:max-w-lg rounded-2xl border-[#e8e3f2] p-0 overflow-hidden max-h-[92dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 pr-14 border-b border-white/10 bg-[#161027]">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-black
                                ${titular.nombre
                                    ? titular.tipo === 'arrendatario' ? 'bg-gradient-to-br from-fuchsia-500 to-fuchsia-600 text-white' : 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] text-[#2a1600]'
                                    : 'bg-white/10 text-white/40'}`}>
                                {titular.nombre ? titular.nombre.charAt(0).toUpperCase() : <Home size={16} />}
                            </div>
                            <DialogTitle className="text-base font-black text-white">
                                Torre {torreSelec} · Apto {aptoSelec}
                            </DialogTitle>
                        </div>
                        {!isAdmin && <p className="text-xs text-white/50 flex items-center gap-1 mt-2"><Eye size={11} /> Solo lectura</p>}
                    </DialogHeader>

                    <div className="px-5 py-5 space-y-5">
                        {/* TITULAR */}
                        <div>
                            <p className="text-xs font-bold text-[#1c1630] uppercase tracking-wider mb-3 flex items-center gap-2">
                                <UserCheck size={13} className="text-[#e8790f]" /> Titular
                            </p>
                            <div className="space-y-3">
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    {isAdmin
                                        ? <input value={titular.nombre} onChange={e => setTitular({ ...titular, nombre: e.target.value })} placeholder="Nombre" required className={inputClass} />
                                        : <div className={inputReadClass}>{titular.nombre || <span className="text-[#c3bbd9]">Sin registro</span>}</div>}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Teléfono</label>
                                        {isAdmin
                                            ? <input value={titular.telefono} onChange={e => setTitular({ ...titular, telefono: e.target.value })} placeholder="300..." type="tel" className={inputClass} />
                                            : <div className={inputReadClass}>
                                                {titular.telefono ? <a href={`tel:${titular.telefono}`} className="text-[#e8790f] font-semibold">{titular.telefono}</a> : <span className="text-[#c3bbd9]">—</span>}
                                            </div>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tipo</label>
                                        {isAdmin
                                            ? <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                                <SelectTrigger className="border-[#e8e3f2] text-sm h-11 rounded-xl"><SelectValue /></SelectTrigger>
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
                                <p className="text-xs font-bold text-[#1c1630] uppercase tracking-wider flex items-center gap-2">
                                    <Users size={13} className="text-[#e8790f]" /> Familiares ({miembros.length})
                                </p>
                                {isAdmin && (
                                    <button type="button" onClick={addFamiliar}
                                        className="flex items-center gap-1 text-xs font-bold text-[#5b4a8a] hover:text-[#e8790f] transition-colors py-1 px-2">
                                        <PlusCircle size={13} /> Añadir
                                    </button>
                                )}
                            </div>

                            {miembros.length === 0
                                ? <p className="text-xs text-[#c3bbd9] py-2">Sin familiares registrados</p>
                                : (
                                    <div className="space-y-2.5">
                                        {miembros.map((m, i) => (
                                            <div key={i} className="rounded-xl border border-[#eee9f6] bg-[#faf8fd] p-3 space-y-2">
                                                {isAdmin ? (
                                                    <>
                                                        <div className="flex gap-2 items-center min-w-0">
                                                            <input value={m.nombre} onChange={e => updateFamiliar(i, 'nombre', e.target.value)}
                                                                placeholder="Nombre completo" className={`${inputClass} flex-1 min-w-0 bg-white`} />
                                                            <button type="button" onClick={() => removeFamiliar(i)}
                                                                className="p-2.5 text-[#c3bbd9] hover:text-red-500 transition-colors shrink-0">
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <input value={m.telefono} onChange={e => updateFamiliar(i, 'telefono', e.target.value)}
                                                                placeholder="Tel. (opcional)" type="tel" className={`${inputClass} bg-white`} />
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
                                                            <span className="text-sm font-bold text-[#1c1630] truncate">{m.nombre || '—'}</span>
                                                            <span className="text-xs px-2 py-0.5 rounded-md bg-white border border-[#eee9f6] text-[#5b4a8a] capitalize shrink-0">{m.tipo || 'propietario'}</span>
                                                        </div>
                                                        {m.telefono
                                                            ? <a href={`tel:${m.telefono}`} className="text-xs text-[#e8790f] font-semibold">{m.telefono}</a>
                                                            : <span className="text-xs text-[#c3bbd9]">Sin teléfono</span>}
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
                                        className="flex-1 py-3 rounded-xl border border-[#e8e3f2] text-sm font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">
                                        Cancelar
                                    </button>
                                    <button type="submit" disabled={guardando}
                                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none">
                                        {guardando ? 'Guardando...' : 'Guardar'}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <button onClick={() => setModalAbierto(false)}
                                className="w-full py-3 rounded-xl border border-[#e8e3f2] text-sm font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">
                                Cerrar
                            </button>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}