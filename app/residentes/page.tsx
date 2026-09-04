'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import {
    guardarApartamento, getVigilantesQR, generarQRPropietario, toggleQR, eliminarQR,
    getCodigosQR, validarQR, registrarAccesoQR,
} from './actions'
import type { ResultadoScanQR } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Users, Trash2, PlusCircle, UserCheck, Eye, Lock,
    QrCode, Camera, CheckCircle2, XCircle, AlertTriangle, Clock,
    Car, ShieldOff, RefreshCw, LogIn, LogOut,
    Building2, Phone, ToggleLeft, ToggleRight,
    User, BadgeCheck, Scan, X, Bike, Search, AlertCircle, Download, ChevronRight,
} from 'lucide-react'
import QRCode from 'qrcode'
import { fmtCol } from '@/lib/utils'

const TORRES = ['5', '6', '7', '8']
const PISOS = ['1', '2', '3', '4', '5', '6']
const APTOS_POR_PISO = ['01', '02', '03', '04']

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const inputReadClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-100
  bg-gray-50 text-gray-700`
const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

// ── Helpers de formato ──────────────────────────────────────────
function fmtCorto(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

// ── Imagen QR (canvas) ───────────────────────────────────────────
function QRImage({ codigo, size = 200 }: { codigo: string; size?: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
        if (canvasRef.current) {
            QRCode.toCanvas(canvasRef.current, codigo, {
                width: size, margin: 2,
                color: { dark: '#0a0a0a', light: '#ffffff' }
            }).catch(() => { })
        }
    }, [codigo, size])
    return <canvas ref={canvasRef} className="rounded-xl" />
}

function InfoChip({ icon, label, color }: { icon: React.ReactNode; label: string; color?: 'red' | 'amber' | 'gray' | 'blue' | 'emerald' }) {
    const cls = {
        red: 'bg-red-50 text-red-700',
        amber: 'bg-amber-50 text-amber-700',
        gray: 'bg-gray-100 text-gray-600',
        blue: 'bg-blue-50 text-blue-700',
        emerald: 'bg-emerald-50 text-emerald-700',
    }
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${cls[color || 'gray']}`}>
            {icon} {label}
        </span>
    )
}

// ════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL — Propietarios (Apartamentos · Escanear · Códigos QR)
// ════════════════════════════════════════════════════════════════
type Tab = 'apartamentos' | 'escanear' | 'qr'

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [isAdmin, setIsAdmin] = useState(false)
    const [isVigilante, setIsVigilante] = useState(false)
    const [perfil, setPerfil] = useState<any>(null)
    const [perfilCargado, setPerfilCargado] = useState(false)
    const [modalAbierto, setModalAbierto] = useState(false)
    const [torreActiva, setTorreActiva] = useState('5')
    const [torreSelec, setTorreSelec] = useState('')
    const [aptoSelec, setAptoSelec] = useState('')
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'propietario' })
    const [miembros, setMiembros] = useState<{ nombre: string; telefono: string; tipo: string }[]>([])
    const [guardando, setGuardando] = useState(false)
    const [tab, setTab] = useState<Tab>('apartamentos')

    // Códigos QR (solo se cargan si es admin — se usan en la pestaña
    // "Códigos QR" y para saber si un apartamento ya tiene QR generado)
    const [codigosQR, setCodigosQR] = useState<any[]>([])
    const [cargandoQR, setCargandoQR] = useState(true)

    const supabase = useRef(createClient()).current

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user) {
                supabase.from('perfiles').select('id, nombre, rol').eq('id', session.user.id).single()
                    .then(({ data }) => {
                        setPerfil(data)
                        setIsAdmin(data?.rol === 'admin')
                        setIsVigilante(data?.rol === 'vigilante' || data?.rol === 'admin')
                        setPerfilCargado(true)
                    })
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

    // Cargar y suscribirse a códigos QR (solo admin: gestionan y ven el estado por apartamento)
    const cargarQR = useCallback(async () => {
        setCargandoQR(true)
        try { setCodigosQR(await getCodigosQR()) } catch { }
        setCargandoQR(false)
    }, [])

    useEffect(() => {
        if (!isAdmin) { setCargandoQR(false); return }
        cargarQR()
        const ch = supabase.channel('codigos_qr_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'codigos_qr' }, cargarQR)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [isAdmin, cargarQR])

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

    // QR activo del apartamento abierto en el modal (si existe)
    const qrDelApto = codigosQR.find(q => q.tipo === 'propietario' && q.apartamento_torre === torreSelec && q.apartamento_numero === aptoSelec && q.activo)
        || codigosQR.find(q => q.tipo === 'propietario' && q.apartamento_torre === torreSelec && q.apartamento_numero === aptoSelec)

    const mostrarTabs = isAdmin || isVigilante

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Propietarios" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 fade-in">

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Propietarios</h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                                {isAdmin ? 'Gestiona apartamentos, propietarios y sus códigos QR' : isVigilante ? 'Consulta apartamentos y escanea códigos QR' : 'Consulta la información'}
                            </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                            {perfilCargado && !isAdmin && !isVigilante && (
                                <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 text-xs font-medium text-gray-500">
                                    <Eye size={11} /> Solo lectura
                                </span>
                            )}
                            {mostrarTabs && (
                                <div className="flex gap-1 bg-white border border-gray-100 rounded-xl p-1 shadow-sm w-fit">
                                    <button onClick={() => setTab('apartamentos')}
                                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                            ${tab === 'apartamentos' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                        <Users size={13} />Apartamentos
                                    </button>
                                    {isVigilante && (
                                        <button onClick={() => setTab('escanear')}
                                            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                                ${tab === 'escanear' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                            <Scan size={13} />Escanear
                                        </button>
                                    )}
                                    {isAdmin && (
                                        <button onClick={() => setTab('qr')}
                                            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                                ${tab === 'qr' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'}`}>
                                            <QrCode size={13} />Códigos QR
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {tab === 'escanear' && isVigilante && <PanelEscaneo />}
                    {tab === 'qr' && isAdmin && (
                        <PanelAdminQR codigosQR={codigosQR} cargando={cargandoQR} onRecargar={cargarQR} onIrAApartamentos={() => setTab('apartamentos')} />
                    )}

                    {tab === 'apartamentos' && (
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                            {/* Tabs torres — scroll horizontal en móvil */}
                            <div className="flex border-b border-gray-100 overflow-x-auto scrollbar-none">
                                {TORRES.map(t => (
                                    <button key={t} onClick={() => setTorreActiva(t)}
                                        className={`px-4 sm:px-6 py-3 sm:py-3.5 text-sm font-semibold whitespace-nowrap transition-colors border-b-2 flex-shrink-0
                        ${torreActiva === t ? 'text-gray-900 border-gray-900 bg-gray-50' : 'text-gray-400 border-transparent hover:text-gray-600'}`}>
                                        Torre {t}
                                    </button>
                                ))}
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
                                                const clickeable = isAdmin || ocupado
                                                return (
                                                    <button key={numero}
                                                        onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                        disabled={!clickeable}
                                                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors
                                                            ${clickeable ? 'active:bg-gray-50' : 'opacity-40 cursor-default'}
                                                        `}>
                                                        {/* Número apto */}
                                                        <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border-2
                                                            ${ocupado ? 'border-blue-200 bg-blue-50' : 'border-gray-100 bg-white'}`}>
                                                            <span className="text-[10px] font-bold text-gray-400 leading-none">T{torreActiva}</span>
                                                            <span className="text-sm font-black text-gray-800 leading-tight">{numero}</span>
                                                        </div>
                                                        {/* Info */}
                                                        <div className="flex-1 min-w-0">
                                                            {ocupado ? (
                                                                <>
                                                                    <p className="text-sm font-semibold text-gray-900 leading-tight">{apto.titular_nombre}</p>
                                                                    <div className="flex items-center gap-2 mt-0.5">
                                                                        {apto.titular_telefono && (
                                                                            <span className="text-xs text-gray-500">{apto.titular_telefono}</span>
                                                                        )}
                                                                        {apto.titular_tipo && (
                                                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium capitalize
                                                                                ${apto.titular_tipo === 'arrendatario' ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-500'}`}>
                                                                                {apto.titular_tipo}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {apto.miembros?.length > 0 && (
                                                                        <p className="text-[11px] text-gray-400 mt-0.5">
                                                                            +{apto.miembros.length} familiar{apto.miembros.length > 1 ? 'es' : ''}
                                                                        </p>
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <p className="text-sm text-gray-300">{isAdmin ? 'Vacío — toca para registrar' : 'Sin propietario registrado'}</p>
                                                            )}
                                                        </div>
                                                        {/* Badge QR */}
                                                        {isAdmin && ocupado && codigosQR.some(q => q.tipo === 'propietario' && q.activo && q.apartamento_torre === torreActiva && q.apartamento_numero === numero) && (
                                                            <QrCode size={14} className="text-emerald-500 shrink-0" />
                                                        )}
                                                        {/* Chevron */}
                                                        {clickeable && (
                                                            <svg className="w-4 h-4 text-gray-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                                            </svg>
                                                        )}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                                <div className="flex items-center gap-3 px-4 py-3 border-t border-gray-100">
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                        <span className="w-3 h-3 rounded border-2 border-blue-200 bg-blue-50 inline-block" /> Ocupado
                                    </span>
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                        <span className="w-3 h-3 rounded border-2 border-gray-100 bg-white inline-block" /> Vacío
                                    </span>
                                    {isAdmin && (
                                        <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                            <QrCode size={12} className="text-emerald-500" /> Con QR activo
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* ── VISTA DESKTOP: grilla original ── */}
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
                                                    const clickeable = isAdmin || ocupado
                                                    const conQR = isAdmin && codigosQR.some(q => q.tipo === 'propietario' && q.activo && q.apartamento_torre === torreActiva && q.apartamento_numero === numero)
                                                    return (
                                                        <button key={numero} onClick={() => clickeable && abrirApto(torreActiva, numero)}
                                                            disabled={!clickeable}
                                                            className={`
                                                                relative rounded-xl border-2 p-3 text-left transition-all
                                                                ${clickeable ? 'hover:scale-[1.02] active:scale-[0.98]' : 'cursor-default opacity-50'}
                                                                ${ocupado ? 'border-blue-200 bg-blue-50' : isAdmin ? 'border-gray-100 bg-white hover:border-gray-200' : 'border-gray-100 bg-white'}
                                                            `}>
                                                            {conQR && (
                                                                <QrCode size={12} className="absolute top-2 right-2 text-emerald-500" />
                                                            )}
                                                            <p className="text-xs font-bold text-gray-400 mb-1 truncate">
                                                                {torreActiva}{numero}
                                                            </p>
                                                            {ocupado
                                                                ? <>
                                                                    <p className="text-xs font-semibold text-gray-700 leading-tight truncate">{apto.titular_nombre}</p>
                                                                    {apto.titular_telefono && (
                                                                        <p className="text-xs text-gray-400 leading-tight truncate mt-0.5">{apto.titular_telefono}</p>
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
                                        <span className="w-3 h-3 rounded border-2 border-blue-200 bg-blue-50 inline-block" /> Ocupado
                                    </span>
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                        <span className="w-3 h-3 rounded border-2 border-gray-100 bg-white inline-block" /> Vacío
                                    </span>
                                    {isAdmin && (
                                        <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                            <QrCode size={12} className="text-emerald-500" /> Con QR activo
                                        </span>
                                    )}
                                    {perfilCargado && !isAdmin && (
                                        <span className="flex items-center gap-1.5 text-xs text-gray-400 ml-auto">
                                            <Lock size={11} /> Vacíos no editables
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                </main>
            </div>

            {/* Modal ficha de apartamento */}
            <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
                <DialogContent className="sm:max-w-lg rounded-2xl border-gray-100 p-0 overflow-hidden max-h-[92dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:w-full">
                    <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100">
                        <DialogTitle className="text-base font-semibold">
                            Torre {torreSelec} · Apto {aptoSelec}
                        </DialogTitle>
                        {!isAdmin && <p className="text-xs text-gray-400 flex items-center gap-1 mt-1"><Eye size={11} /> Solo lectura</p>}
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

                        {/* CÓDIGO QR — solo admin y solo si el apto tiene titular registrado */}
                        {isAdmin && titular.nombre.trim() && (
                            <QRApartamentoBlock
                                torre={torreSelec}
                                numero={aptoSelec}
                                titular={titular}
                                qr={qrDelApto}
                                cargando={cargandoQR}
                                onCambio={cargarQR}
                            />
                        )}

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

// ════════════════════════════════════════════════════════════════
// BLOQUE DE QR DENTRO DE LA FICHA DEL APARTAMENTO
// Esta es la forma "fácil" de generar el QR: no hay que buscar el
// apartamento otra vez, ya se sabe torre/número/titular. Un clic y listo.
// ════════════════════════════════════════════════════════════════
function QRApartamentoBlock({ torre, numero, titular, qr, cargando, onCambio }: {
    torre: string
    numero: string
    titular: { nombre: string; telefono: string; tipo: string }
    qr: any | null
    cargando: boolean
    onCambio: () => void
}) {
    const [generando, setGenerando] = useState(false)
    const [error, setError] = useState('')
    const [mostrarQR, setMostrarQR] = useState(false)
    const [toggling, setToggling] = useState(false)
    const [opciones, setOpciones] = useState(false)
    const [vencimiento, setVencimiento] = useState('')

    useEffect(() => { setMostrarQR(false); setOpciones(false); setVencimiento(''); setError('') }, [torre, numero])

    const vencido = qr?.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    const activo = qr?.activo && !vencido

    const handleGenerar = async () => {
        setGenerando(true); setError('')
        try {
            await generarQRPropietario({
                torre, numero,
                nombre_arrendatario: titular.tipo === 'arrendatario' ? titular.nombre : undefined,
                fecha_vencimiento: vencimiento || undefined,
            })
            setMostrarQR(true)
            onCambio()
        } catch (err: any) { setError(err.message || 'No se pudo generar el QR.') }
        setGenerando(false)
    }

    const handleToggle = async () => {
        if (!qr) return
        setToggling(true)
        try { await toggleQR(qr.id, !qr.activo); onCambio() } catch (err: any) { setError(err.message) }
        setToggling(false)
    }

    const descargar = () => {
        const c = document.getElementById(`qr-canvas-${qr?.id || 'nuevo'}`)?.querySelector('canvas') as HTMLCanvasElement
        if (c) { const a = document.createElement('a'); a.download = `qr-T${torre}-${numero}.png`; a.href = c.toDataURL(); a.click() }
    }

    return (
        <div>
            <p className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                <QrCode size={13} /> Código QR de acceso
            </p>

            {cargando ? (
                <div className="h-16 rounded-xl bg-gray-50 animate-pulse" />
            ) : qr ? (
                <div className={`rounded-xl border p-4 space-y-3 ${activo ? 'bg-emerald-50/60 border-emerald-100' : 'bg-gray-50 border-gray-200'}`}>
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            {vencido ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700"><Clock size={9} />Vencido</span>
                            ) : qr.activo ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700"><BadgeCheck size={9} />Activo</span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-200 text-gray-600"><ShieldOff size={9} />Inactivo</span>
                            )}
                            <span className="text-[11px] text-gray-400">Creado {fmtCorto(qr.created_at)}</span>
                        </div>
                        <button type="button" onClick={() => setMostrarQR(v => !v)}
                            className="text-xs font-semibold text-gray-600 hover:text-gray-900 flex items-center gap-1">
                            {mostrarQR ? 'Ocultar' : 'Ver QR'} <ChevronRight size={12} className={`transition-transform ${mostrarQR ? 'rotate-90' : ''}`} />
                        </button>
                    </div>

                    {qr.visitante_nombre && (
                        <p className="text-xs text-amber-600"><span className="font-semibold">Arrendatario en el QR:</span> {qr.visitante_nombre}</p>
                    )}

                    {mostrarQR && (
                        <div className="flex flex-col items-center gap-3 pt-1">
                            <div id={`qr-canvas-${qr.id}`} className="p-3 bg-white rounded-2xl border border-gray-100">
                                <QRImage codigo={qr.codigo} size={160} />
                            </div>
                            <button type="button" onClick={descargar}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-white transition-colors">
                                <Download size={13} /> Descargar
                            </button>
                        </div>
                    )}

                    <div className="flex gap-2 pt-1 border-t border-gray-100/80">
                        <button type="button" onClick={handleToggle} disabled={toggling || vencido}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-40">
                            {qr.activo ? <ToggleRight size={14} className="text-emerald-500" /> : <ToggleLeft size={14} />}
                            {toggling ? 'Actualizando…' : qr.activo ? 'Desactivar' : 'Activar'}
                        </button>
                    </div>
                    {error && <p className="text-xs text-red-500">{error}</p>}
                </div>
            ) : (
                <div className="rounded-xl border border-dashed border-gray-200 p-4 space-y-3">
                    <p className="text-xs text-gray-400">Este apartamento aún no tiene un código QR. Se genera al instante, para {titular.nombre}.</p>

                    <button type="button" onClick={() => setOpciones(v => !v)}
                        className="text-[11px] font-semibold text-gray-400 hover:text-gray-600 transition-colors">
                        {opciones ? 'Ocultar opciones' : '+ Fecha de vencimiento (opcional)'}
                    </button>
                    {opciones && (
                        <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                            className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900" />
                    )}

                    {error && (
                        <div className="flex items-center gap-2 p-2.5 bg-red-50 rounded-lg">
                            <XCircle size={13} className="text-red-400 shrink-0" />
                            <p className="text-xs text-red-600">{error}</p>
                        </div>
                    )}

                    <button type="button" onClick={handleGenerar} disabled={generando}
                        className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                        {generando ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generando…</> : <><QrCode size={15} />Generar código QR</>}
                    </button>
                </div>
            )}
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL DE ESCANEO (vigilantes / admin)
// ════════════════════════════════════════════════════════════════
function PanelEscaneo() {
    const [modo, setModo] = useState<'idle' | 'camara' | 'resultado'>('idle')
    const [resultado, setResultado] = useState<ResultadoScanQR | null>(null)
    const [procesando, setProcesando] = useState(false)
    const [accionHecha, setAccionHecha] = useState<'entrada' | 'salida' | null>(null)
    const [placaSelec, setPlacaSelec] = useState('')
    const [vigilanteId, setVigilanteId] = useState('')
    const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
    const [pendienteCobro, setPendienteCobro] = useState<{ snap: any } | null>(null)
    const [config, setConfig] = useState<{ tarifa_carro: number; tarifa_moto: number } | null>(null)
    const [errorAcceso, setErrorAcceso] = useState('')
    const videoRef = useRef<HTMLVideoElement>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const scanIntervalRef = useRef<NodeJS.Timeout | null>(null)

    useEffect(() => {
        getVigilantesQR().then(setVigilantes).catch(() => { })
        const supabase = createClient()
        supabase.from('configuracion').select('tarifa_carro, tarifa_moto').single()
            .then(({ data }) => { if (data) setConfig(data) })
    }, [])

    const detenerCamara = useCallback(() => {
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop())
            streamRef.current = null
        }
    }, [])

    const abrirCamara = useCallback(async () => {
        setModo('camara')
        setResultado(null)
        setAccionHecha(null)
        setPlacaSelec('')
        setErrorAcceso('')
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
            })
            streamRef.current = stream
            if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play() }
            // @ts-ignore
            if ('BarcodeDetector' in window) {
                // @ts-ignore
                const detector = new BarcodeDetector({ formats: ['qr_code'] })
                scanIntervalRef.current = setInterval(async () => {
                    if (!videoRef.current || videoRef.current.readyState < 2) return
                    try {
                        const barcodes = await detector.detect(videoRef.current)
                        if (barcodes.length > 0) {
                            detenerCamara()
                            await procesarCodigo(barcodes[0].rawValue)
                        }
                    } catch { }
                }, 300)
            }
        } catch {
            setModo('idle')
            alert('No se pudo acceder a la cámara. Verifica los permisos del navegador.')
        }
    }, [detenerCamara])

    const procesarCodigo = useCallback(async (codigo: string) => {
        setProcesando(true)
        setModo('resultado')
        const res = await validarQR(codigo)
        setResultado(res)
        setProcesando(false)
    }, [])

    const buildSnap = () => {
        if (!resultado?.ok) return null
        const snap: any = { tipo: resultado.tipo }
        if (resultado.tipo === 'propietario') {
            snap.titular = resultado.apartamento?.titular_nombre
            snap.arrendatario = resultado.qr.visitante_nombre || null
            snap.torre = resultado.qr.apartamento_torre
            snap.numero = resultado.qr.apartamento_numero
            snap.placa = placaSelec || resultado.vehiculos[0]?.placa
            snap.tipo_vehiculo = resultado.vehiculos.find((v: any) => v.placa === placaSelec)?.tipo_vehiculo || resultado.vehiculos[0]?.tipo_vehiculo
        } else {
            snap.visitante_nombre = resultado.qr.visitante_nombre
            snap.celular = resultado.qr.visitante_celular
            snap.visita_a = resultado.qr.visita_a
            snap.placa = resultado.qr.placa || 'QR-VISIT'
            snap.tipo_vehiculo = resultado.qr.tipo_vehiculo || 'carro'
        }
        return snap
    }

    const registrarAcceso = async (tipoAcceso: 'entrada' | 'salida') => {
        if (!resultado?.ok) return
        const snap = buildSnap()
        if (!snap) return
        if (tipoAcceso === 'salida' && resultado.tipo === 'visitante') {
            setPendienteCobro({ snap })
            return
        }
        await ejecutarRegistro(tipoAcceso, snap)
    }

    const ejecutarRegistro = async (tipoAcceso: 'entrada' | 'salida', snap: any, estadoPago?: 'pagado' | 'pendiente', valorCobrado?: number, motivoPendiente?: string) => {
        setProcesando(true)
        try {
            await registrarAccesoQR({
                codigo_qr_id: resultado!.ok ? resultado!.qr.id : '',
                tipo_acceso: tipoAcceso,
                placa: snap.placa,
                tipo_vehiculo: snap.tipo_vehiculo,
                info_snapshot: snap,
                vigilante_id: vigilanteId || undefined,
                estado_pago: estadoPago,
                valor_cobrado: valorCobrado,
                motivo_pendiente: motivoPendiente,
            })
            setPendienteCobro(null)
            setAccionHecha(tipoAcceso)
        } catch (err: any) {
            setErrorAcceso(err.message || 'Error al registrar acceso')
        }
        setProcesando(false)
    }

    const resetear = () => { setModo('idle'); setResultado(null); setAccionHecha(null); setErrorAcceso('') }

    useEffect(() => () => detenerCamara(), [detenerCamara])

    return (
        <>
            {errorAcceso && (
                <div className="flex items-center gap-3 px-4 py-3 bg-red-50 border border-red-100 rounded-2xl">
                    <AlertCircle size={15} className="text-red-400 shrink-0" />
                    <p className="text-sm text-red-600 flex-1">{errorAcceso}</p>
                    <button onClick={() => setErrorAcceso('')} className="text-red-300 hover:text-red-500 transition-colors"><X size={14} /></button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                {(resultado || procesando) && (
                    <div className="lg:hidden">
                        <PanelResultado
                            resultado={resultado}
                            procesando={procesando}
                            accionHecha={accionHecha}
                            placaSelec={placaSelec}
                            onPlacaChange={setPlacaSelec}
                            onRegistrar={registrarAcceso}
                            vigilantes={vigilantes}
                            vigilanteId={vigilanteId}
                            onVigilanteChange={setVigilanteId}
                            onReset={resetear}
                        />
                    </div>
                )}

                <div className="space-y-3">
                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Camera size={15} className="text-gray-400" />
                                <h2 className="font-semibold text-gray-900 text-sm">Escáner QR</h2>
                            </div>
                            {modo === 'camara' && (
                                <button onClick={() => { detenerCamara(); setModo('idle') }}
                                    className="p-1.5 text-gray-400 hover:text-gray-700 transition-colors rounded-lg hover:bg-gray-50">
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        <div className="p-5">
                            {modo === 'idle' && (
                                <div className="flex flex-col items-center gap-5 py-8">
                                    <div className="relative">
                                        <div className="w-28 h-28 rounded-3xl bg-gray-900 flex items-center justify-center shadow-lg">
                                            <QrCode size={52} className="text-white" />
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center shadow-md">
                                            <Camera size={16} className="text-white" />
                                        </div>
                                    </div>
                                    <div className="text-center">
                                        <p className="font-bold text-gray-900 text-base">Listo para escanear</p>
                                        <p className="text-sm text-gray-400 mt-1">Abre la cámara y apunta<br />al código QR del residente</p>
                                    </div>
                                    <button
                                        onClick={abrirCamara}
                                        className="flex items-center gap-2.5 px-6 py-3.5 bg-gray-900 text-white rounded-2xl
                                            text-sm font-bold hover:bg-gray-800 transition-colors shadow-sm
                                            active:scale-[0.97]"
                                    >
                                        <Camera size={18} /> Abrir cámara
                                    </button>
                                </div>
                            )}

                            {modo === 'camara' && (
                                <div className="relative">
                                    <video
                                        ref={videoRef}
                                        className="w-full rounded-2xl bg-black aspect-video object-cover"
                                        muted playsInline
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                        <div className="w-52 h-52 relative">
                                            <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                                            <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                                            <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                                            <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                                            <div className="absolute inset-x-4 top-1/2 h-0.5 bg-emerald-400/70 animate-pulse" />
                                        </div>
                                    </div>
                                    <p className="text-center text-xs text-white/80 mt-2 font-medium">
                                        Apunta la cámara al código QR
                                    </p>
                                </div>
                            )}

                            {modo === 'resultado' && (
                                <div className="flex flex-col items-center gap-3 py-4">
                                    <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                                        <CheckCircle2 size={28} className="text-emerald-500" />
                                    </div>
                                    <p className="text-sm text-gray-500 font-medium">QR escaneado</p>
                                    <button
                                        onClick={resetear}
                                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200
                                            text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                                    >
                                        <RefreshCw size={14} /> Escanear otro
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {modo === 'idle' && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-blue-50 border border-blue-100 rounded-2xl">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                                <Scan size={13} className="text-blue-600" />
                            </div>
                            <p className="text-xs text-blue-700 leading-relaxed">
                                <span className="font-semibold">¿Cómo funciona?</span> El sistema detecta el QR automáticamente al apuntar la cámara. No necesitas tocar nada.
                            </p>
                        </div>
                    )}
                </div>

                <div className="hidden lg:block">
                    <PanelResultado
                        resultado={resultado}
                        procesando={procesando}
                        accionHecha={accionHecha}
                        placaSelec={placaSelec}
                        onPlacaChange={setPlacaSelec}
                        onRegistrar={registrarAcceso}
                        vigilantes={vigilantes}
                        vigilanteId={vigilanteId}
                        onVigilanteChange={setVigilanteId}
                        onReset={resetear}
                    />
                </div>
            </div>

            {pendienteCobro && resultado?.ok && (
                <ModalCobroQR
                    snap={pendienteCobro.snap}
                    config={config}
                    ultimaEntrada={resultado.ultimoAcceso}
                    onConfirm={(estado, valor, motivo) => ejecutarRegistro('salida', pendienteCobro.snap, estado, valor, motivo)}
                    onClose={() => setPendienteCobro(null)}
                />
            )}
        </>
    )
}

// ─── Panel resultado unificado ────────────────────────────────
function PanelResultado({ resultado, procesando, accionHecha, placaSelec, onPlacaChange, onRegistrar, vigilantes, vigilanteId, onVigilanteChange, onReset }: {
    resultado: ResultadoScanQR | null
    procesando: boolean
    accionHecha: 'entrada' | 'salida' | null
    placaSelec: string
    onPlacaChange: (p: string) => void
    onRegistrar: (tipo: 'entrada' | 'salida') => void
    vigilantes: { id: string; nombre: string }[]
    vigilanteId: string
    onVigilanteChange: (id: string) => void
    onReset: () => void
}) {
    if (procesando && !resultado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 flex flex-col items-center gap-4">
                <div className="w-12 h-12 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
                <p className="text-sm text-gray-500 font-medium">Validando código QR…</p>
            </div>
        )
    }

    if (resultado && !resultado.ok) {
        const colores: Record<string, string> = {
            INVALIDO: 'bg-red-50 border-red-100',
            INACTIVO: 'bg-gray-50 border-gray-200',
            VENCIDO: 'bg-amber-50 border-amber-100',
            ERROR: 'bg-red-50 border-red-100',
        }
        const iconos: Record<string, React.ReactNode> = {
            INVALIDO: <XCircle size={28} className="text-red-500" />,
            INACTIVO: <ShieldOff size={28} className="text-gray-500" />,
            VENCIDO: <Clock size={28} className="text-amber-500" />,
            ERROR: <AlertTriangle size={28} className="text-red-400" />,
        }
        const codigo = resultado.codigo_error || 'ERROR'
        return (
            <div className={`rounded-2xl border p-6 flex flex-col items-center gap-4 ${colores[codigo] || colores.ERROR}`}>
                <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-sm">
                    {iconos[codigo] || iconos.ERROR}
                </div>
                <div className="text-center">
                    <p className="font-bold text-gray-900 text-base">Acceso no permitido</p>
                    <p className="text-sm text-gray-600 mt-1">{resultado.error}</p>
                </div>
                <button onClick={onReset}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200
                        text-sm font-semibold text-gray-600 hover:bg-white transition-colors">
                    <RefreshCw size={14} /> Escanear otro
                </button>
            </div>
        )
    }

    if (resultado?.ok && accionHecha) {
        const esEntrada = accionHecha === 'entrada'
        return (
            <div className={`rounded-2xl border p-8 flex flex-col items-center gap-4
                ${esEntrada ? 'bg-emerald-50 border-emerald-100' : 'bg-gray-50 border-gray-200'}`}>
                <div className={`w-20 h-20 rounded-full flex items-center justify-center shadow-md
                    ${esEntrada ? 'bg-emerald-500' : 'bg-gray-800'}`}>
                    {esEntrada
                        ? <LogIn size={36} className="text-white" />
                        : <LogOut size={36} className="text-white" />}
                </div>
                <div className="text-center">
                    <p className={`font-black text-2xl ${esEntrada ? 'text-emerald-700' : 'text-gray-800'}`}>
                        {esEntrada ? '¡Entrada!' : '¡Salida!'}
                    </p>
                    <p className="text-sm text-gray-600 mt-1 font-medium">
                        {resultado.tipo === 'propietario'
                            ? resultado.apartamento?.titular_nombre
                            : resultado.qr.visitante_nombre}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">Acceso registrado exitosamente</p>
                </div>
                <button onClick={onReset}
                    className="mt-2 flex items-center gap-2 px-5 py-3 rounded-2xl bg-gray-900
                        text-white text-sm font-bold hover:bg-gray-800 transition-colors active:scale-[0.97]">
                    <Camera size={16} /> Escanear otro
                </button>
            </div>
        )
    }

    if (!resultado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
                <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                    <Scan size={28} className="text-gray-200" />
                </div>
                <p className="text-sm font-semibold text-gray-400">Esperando escaneo</p>
                <p className="text-xs text-gray-300">El resultado del QR aparecerá aquí</p>
            </div>
        )
    }

    const esPropietario = resultado.tipo === 'propietario'
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className={`px-5 py-4 flex items-center gap-3 ${esPropietario ? 'bg-blue-600' : 'bg-violet-600'}`}>
                <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    {esPropietario
                        ? <Building2 size={20} className="text-white" />
                        : <User size={20} className="text-white" />}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                        {esPropietario ? 'Propietario / Residente' : 'Visitante autorizado'}
                    </p>
                    <p className="font-black text-white text-base leading-tight truncate">
                        {esPropietario ? resultado.apartamento?.titular_nombre || '—' : resultado.qr.visitante_nombre}
                    </p>
                </div>
                <BadgeCheck size={20} className="text-white/80 shrink-0" />
            </div>

            <div className="p-5 space-y-4">
                {esPropietario && (
                    <>
                        <div className="flex flex-wrap gap-2">
                            <InfoChip icon={<Building2 size={11} />} label={`T${resultado.qr.apartamento_torre} · Apto ${resultado.qr.apartamento_numero}`} color="blue" />
                            {resultado.apartamento?.titular_telefono && (
                                <InfoChip icon={<Phone size={11} />} label={resultado.apartamento.titular_telefono} />
                            )}
                        </div>
                        {resultado.qr.visitante_nombre && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-xl">
                                <User size={12} className="text-amber-500 shrink-0" />
                                <p className="text-xs text-amber-700"><span className="font-semibold">Arrendatario:</span> {resultado.qr.visitante_nombre}</p>
                            </div>
                        )}
                        {resultado.vehiculos.length > 0 && (
                            <div>
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                                    {resultado.vehiculos.length > 1 ? 'Selecciona el vehículo' : 'Vehículo'}
                                </p>
                                <div className="space-y-1.5">
                                    {resultado.vehiculos.map((v: any) => (
                                        <button key={v.placa} onClick={() => onPlacaChange(v.placa)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left
                                                ${placaSelec === v.placa
                                                    ? 'border-blue-400 bg-blue-50'
                                                    : 'border-gray-100 bg-gray-50 hover:border-gray-200'}`}>
                                            {v.tipo_vehiculo === 'moto'
                                                ? <Bike size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400'} />
                                                : <Car size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400'} />}
                                            <div className="flex-1">
                                                <p className="font-bold text-sm text-gray-900">{v.placa}</p>
                                                <p className="text-[10px] text-gray-400 capitalize">{v.tipo_vehiculo} · {v.relacion}</p>
                                            </div>
                                            {placaSelec === v.placa && <div className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />}
                                        </button>
                                    ))}
                                </div>
                                {resultado.vehiculos.length > 1 && !placaSelec && (
                                    <p className="text-[10px] text-amber-600 mt-1.5 font-medium">↑ Selecciona el vehículo que ingresa o sale</p>
                                )}
                            </div>
                        )}
                    </>
                )}

                {!esPropietario && (
                    <div className="flex flex-wrap gap-2">
                        {resultado.qr.visitante_celular && (
                            <InfoChip icon={<Phone size={11} />} label={resultado.qr.visitante_celular} />
                        )}
                        {resultado.qr.visita_a && (
                            <InfoChip icon={<Building2 size={11} />} label={`Visita: ${resultado.qr.visita_a}`} color="blue" />
                        )}
                        {resultado.qr.tipo_vehiculo && (
                            <InfoChip
                                icon={resultado.qr.tipo_vehiculo === 'moto' ? <Bike size={11} /> : <Car size={11} />}
                                label={`${resultado.qr.tipo_vehiculo}${resultado.qr.placa ? ` · ${resultado.qr.placa}` : ''}`}
                            />
                        )}
                    </div>
                )}

                {resultado.ultimoAcceso && (
                    <div className="flex items-center gap-2 text-[11px] text-gray-400 px-3 py-2 bg-gray-50 rounded-xl">
                        <Clock size={12} />
                        <span>Último acceso: <span className="font-semibold">{resultado.ultimoAcceso.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'}</span> · {fmtCorto(resultado.ultimoAcceso.fecha_acceso)}</span>
                    </div>
                )}

                <div>
                    <label className="block text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
                        Vigilante que registra <span className="text-red-400">*</span>
                    </label>
                    <select
                        value={vigilanteId}
                        onChange={e => onVigilanteChange(e.target.value)}
                        className={`w-full px-3 py-3 text-sm rounded-xl border-2 focus:outline-none bg-white text-gray-900 transition-colors font-medium
                            ${!vigilanteId ? 'border-red-200 bg-red-50' : 'border-gray-200'}`}
                    >
                        <option value="">— Selecciona tu nombre —</option>
                        {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                    </select>
                    {!vigilanteId && (
                        <p className="text-[10px] text-red-500 mt-1">Selecciona tu nombre para poder registrar</p>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                        onClick={() => onRegistrar('salida')}
                        disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className="flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.97] bg-gray-900 text-white hover:bg-gray-800 shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <LogOut size={16} /> Salida
                    </button>
                    <button
                        onClick={() => onRegistrar('entrada')}
                        disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className="flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.97] bg-emerald-500 text-white hover:bg-emerald-600 shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <LogIn size={16} /> Entrada
                    </button>
                </div>
            </div>
        </div>
    )
}

// ─── Modal cobro visitante ────────────────────────────────────
function ModalCobroQR({ snap, config, ultimaEntrada, onConfirm, onClose }: {
    snap: any
    config: { tarifa_carro: number; tarifa_moto: number } | null
    ultimaEntrada: any
    onConfirm: (estado: 'pagado' | 'pendiente', valor: number, motivo?: string) => void
    onClose: () => void
}) {
    const [opcion, setOpcion] = useState<'pagado' | 'pendiente' | null>(null)
    const [motivo, setMotivo] = useState('')
    const [loading, setLoading] = useState(false)

    const valor = (() => {
        if (!ultimaEntrada?.fecha_acceso || !config) return 0
        const mins = Math.floor((Date.now() - new Date(ultimaEntrada.fecha_acceso).getTime()) / 60000)
        const horas = mins / 60
        if (horas <= 2) return 0
        const bloques = Math.ceil(horas / 12)
        const tarifa = snap.tipo_vehiculo === 'moto' ? config.tarifa_moto : config.tarifa_carro
        return bloques * tarifa
    })()

    const handleConfirm = async () => {
        if (!opcion || (opcion === 'pendiente' && !motivo.trim())) return
        setLoading(true)
        await onConfirm(opcion, valor, motivo.trim() || undefined)
        setLoading(false)
    }

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100">
                    <div>
                        <h2 className="font-bold text-gray-900">Registrar salida</h2>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {snap.visitante_nombre} · <span className="font-bold text-gray-700">{snap.placa}</span>
                            {valor > 0 && <> · <span className="font-bold text-emerald-700">{fmtPesos(valor)}</span></>}
                            {valor === 0 && <> · <span className="text-emerald-600 font-semibold">Gratis</span></>}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors">
                        <X size={18} />
                    </button>
                </div>
                <div className="px-5 py-5 space-y-3">
                    {(['pagado', 'pendiente'] as const).map(op => (
                        <button key={op} onClick={() => setOpcion(op)}
                            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                                ${opcion === op
                                    ? op === 'pagado' ? 'border-emerald-400 bg-emerald-50' : 'border-amber-400 bg-amber-50'
                                    : 'border-gray-100 bg-white hover:border-gray-200'}`}>
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
                                ${opcion === op ? op === 'pagado' ? 'bg-emerald-100' : 'bg-amber-100' : 'bg-gray-100'}`}>
                                {op === 'pagado'
                                    ? <CheckCircle2 size={20} className={opcion === op ? 'text-emerald-600' : 'text-gray-400'} />
                                    : <AlertCircle size={20} className={opcion === op ? 'text-amber-600' : 'text-gray-400'} />}
                            </div>
                            <div>
                                <p className={`font-semibold text-sm ${opcion === op ? op === 'pagado' ? 'text-emerald-800' : 'text-amber-800' : 'text-gray-800'}`}>
                                    {op === 'pagado' ? 'Pagó de inmediato' : 'Quedó pendiente'}
                                </p>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    {op === 'pagado' ? 'Canceló el valor al salir' : 'El pago se realizará después'}
                                </p>
                            </div>
                            {opcion === op && <div className={`ml-auto w-4 h-4 rounded-full shrink-0 ${op === 'pagado' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
                        </button>
                    ))}
                    {opcion === 'pendiente' && (
                        <input value={motivo} onChange={e => setMotivo(e.target.value)}
                            placeholder="Motivo del pendiente (obligatorio)"
                            className="w-full px-3 py-2.5 text-sm rounded-xl border border-amber-200 focus:outline-none focus:border-amber-400 bg-amber-50 text-gray-900 placeholder:text-amber-300" />
                    )}
                    <button onClick={handleConfirm}
                        disabled={!opcion || loading || (opcion === 'pendiente' && !motivo.trim())}
                        className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
                        {loading
                            ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Registrando…</>
                            : 'Confirmar salida'}
                    </button>
                </div>
            </div>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL ADMIN — Gestión de QRs (listar / activar / desactivar / eliminar)
// La creación vive en la ficha del apartamento (pestaña Apartamentos).
// Los QR de visitante ya existentes se muestran de solo consulta:
// se pueden ver y desactivar, pero no crear nuevos ni eliminar.
// ════════════════════════════════════════════════════════════════
function PanelAdminQR({ codigosQR, cargando, onRecargar, onIrAApartamentos }: {
    codigosQR: any[]
    cargando: boolean
    onRecargar: () => void
    onIrAApartamentos: () => void
}) {
    const [qrSelec, setQrSelec] = useState<any | null>(null)
    const [toggling, setToggling] = useState<string | null>(null)
    const [eliminando, setEliminando] = useState<string | null>(null)
    const [confirmElim, setConfirmElim] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<'todos' | 'propietario' | 'visitante'>('todos')
    const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activo' | 'inactivo'>('todos')

    const handleToggle = async (id: string, activo: boolean) => {
        setToggling(id)
        try { await toggleQR(id, !activo); onRecargar() } catch (e: any) { alert(e.message) }
        setToggling(null)
    }

    const handleEliminar = async (id: string) => {
        setEliminando(id)
        try { await eliminarQR(id); setConfirmElim(null); onRecargar() } catch (e: any) { alert(e.message) }
        setEliminando(null)
    }

    const qrsFiltrados = codigosQR.filter(q => {
        const vencido = q.fecha_vencimiento && new Date(q.fecha_vencimiento) < new Date()
        const matchTipo = filtroTipo === 'todos' || q.tipo === filtroTipo
        const matchEstado = filtroEstado === 'todos'
            || (filtroEstado === 'activo' && q.activo && !vencido)
            || (filtroEstado === 'inactivo' && (!q.activo || vencido))
        const matchBusq = !busqueda.trim() || (() => {
            const b = busqueda.toLowerCase()
            return (
                q.apartamento_torre?.toLowerCase().includes(b) ||
                q.apartamento_numero?.toLowerCase().includes(b) ||
                q.visitante_nombre?.toLowerCase().includes(b) ||
                `t${q.apartamento_torre}-${q.apartamento_numero}`.includes(b)
            )
        })()
        return matchTipo && matchEstado && matchBusq
    })

    const propietarios = qrsFiltrados.filter(q => q.tipo === 'propietario')
    const visitantes = qrsFiltrados.filter(q => q.tipo === 'visitante')

    return (
        <div className="space-y-4">
            {/* Cabecera + acceso rápido a generar */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                    <p className="text-sm font-bold text-gray-900">Códigos QR generados</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                        <span className="text-gray-600 font-semibold">{codigosQR.length}</span> en total ·{' '}
                        <span className="text-emerald-500 font-semibold">{codigosQR.filter(q => q.activo).length}</span> activos
                    </p>
                </div>
                <button onClick={onIrAApartamentos}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-gray-800 transition-colors shrink-0">
                    <QrCode size={14} /> Generar QR de un apartamento
                </button>
            </div>

            {/* Filtros */}
            <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        value={busqueda}
                        onChange={e => setBusqueda(e.target.value)}
                        placeholder="Buscar por torre, apto o nombre…"
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-gray-50 text-gray-900 transition-colors"
                    />
                </div>
                <div className="flex gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                    {([['todos', 'Todos'], ['propietario', 'Prop.'], ['visitante', 'Vis.']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroTipo(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                ${filtroTipo === val ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-400 hover:text-gray-600'}`}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                    {([['todos', 'Todos'], ['activo', 'Activos'], ['inactivo', 'Inactivos']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroEstado(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                ${filtroEstado === val ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-400 hover:text-gray-600'}`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Grid de tarjetas */}
            {cargando ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="bg-white rounded-2xl border border-gray-100 h-40 animate-pulse" />
                    ))}
                </div>
            ) : qrsFiltrados.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-12 flex flex-col items-center gap-3">
                    <QrCode size={36} className="text-gray-200" />
                    <p className="text-sm font-semibold text-gray-400">
                        {codigosQR.length === 0 ? 'No hay QRs generados todavía' : 'Sin resultados para los filtros'}
                    </p>
                    {codigosQR.length === 0 && (
                        <button onClick={onIrAApartamentos} className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline underline-offset-2">
                            Ir a la ficha de un apartamento para generar el primero
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-5">
                    {propietarios.length > 0 && (
                        <div>
                            <div className="flex items-center gap-2 mb-3 px-1">
                                <div className="w-5 h-5 rounded-md bg-blue-100 flex items-center justify-center">
                                    <Building2 size={11} className="text-blue-600" />
                                </div>
                                <h3 className="text-sm font-bold text-gray-700">Propietarios</h3>
                                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{propietarios.length}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {propietarios.map(q => (
                                    <TarjetaQR key={q.id} qr={q} onToggle={handleToggle} toggling={toggling}
                                        onVer={setQrSelec} onEliminar={setConfirmElim} />
                                ))}
                            </div>
                        </div>
                    )}
                    {visitantes.length > 0 && (
                        <div>
                            <div className="flex items-center gap-2 mb-3 px-1">
                                <div className="w-5 h-5 rounded-md bg-violet-100 flex items-center justify-center">
                                    <User size={11} className="text-violet-600" />
                                </div>
                                <h3 className="text-sm font-bold text-gray-700">Visitantes</h3>
                                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{visitantes.length}</span>
                                <span className="text-[10px] text-gray-400 ml-1">· ya no se pueden crear, solo consultar/desactivar</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {visitantes.map(q => (
                                    <TarjetaQR key={q.id} qr={q} onToggle={handleToggle} toggling={toggling}
                                        onVer={setQrSelec} onEliminar={setConfirmElim} soloConsulta />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {qrSelec && <ModalVerQR qr={qrSelec} onClose={() => setQrSelec(null)} />}

            {confirmElim && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmElim(null)} />
                    <div className="relative bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center">
                                <Trash2 size={18} className="text-red-500" />
                            </div>
                            <div>
                                <p className="font-bold text-gray-900">¿Eliminar QR?</p>
                                <p className="text-xs text-gray-400">Esta acción no se puede deshacer</p>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setConfirmElim(null)}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={() => handleEliminar(confirmElim)} disabled={eliminando === confirmElim}
                                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold hover:bg-red-600 transition-colors disabled:opacity-60">
                                {eliminando === confirmElim ? 'Eliminando…' : 'Sí, eliminar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

// ─── Tarjeta QR individual ────────────────────────────────────
function TarjetaQR({ qr, onToggle, toggling, onVer, onEliminar, soloConsulta = false }: {
    qr: any
    onToggle: (id: string, activo: boolean) => void
    toggling: string | null
    onVer: (qr: any) => void
    onEliminar: (id: string) => void
    soloConsulta?: boolean
}) {
    const vencido = qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    const esPropietario = qr.tipo === 'propietario'
    const activo = qr.activo && !vencido

    return (
        <div className={`
            rounded-2xl border overflow-hidden transition-all duration-150 hover:shadow-md hover:-translate-y-0.5
            ${!activo ? 'bg-gray-50 border-gray-200 opacity-75' : esPropietario ? 'bg-white border-blue-100' : 'bg-white border-violet-100'}
        `}>
            <div className={`h-1 w-full ${!activo ? 'bg-gray-200' : esPropietario ? 'bg-blue-500' : 'bg-violet-500'}`} />

            <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                            {esPropietario
                                ? <Building2 size={13} className="text-blue-500 shrink-0" />
                                : <User size={13} className="text-violet-500 shrink-0" />}
                            <p className="font-black text-gray-900 text-base leading-none">
                                {esPropietario
                                    ? `T${qr.apartamento_torre}-${qr.apartamento_numero}`
                                    : qr.visitante_nombre}
                            </p>
                        </div>
                        {esPropietario && qr.visitante_nombre && (
                            <p className="text-xs text-amber-600 font-medium ml-4">
                                Arrendatario: {qr.visitante_nombre}
                            </p>
                        )}
                        {!esPropietario && qr.visita_a && (
                            <p className="text-xs text-gray-400 ml-4 truncate">{qr.visita_a}</p>
                        )}
                    </div>
                    {vencido ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 shrink-0">
                            <Clock size={9} />Vencido
                        </span>
                    ) : activo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0">
                            <BadgeCheck size={9} />Activo
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 shrink-0">
                            <ShieldOff size={9} />Inactivo
                        </span>
                    )}
                </div>

                <p className="text-[10px] text-gray-400">
                    Creado {fmtCorto(qr.created_at)}
                    {qr.fecha_vencimiento && ` · Vence ${fmtCorto(qr.fecha_vencimiento)}`}
                </p>

                <div className="flex items-center gap-1.5 pt-1 border-t border-gray-100">
                    <button onClick={() => onVer(qr)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl
                            text-xs font-semibold text-gray-600 bg-gray-50 hover:bg-gray-100 transition-colors border border-gray-200">
                        <QrCode size={13} /> Ver QR
                    </button>

                    <button
                        onClick={() => onToggle(qr.id, qr.activo)}
                        disabled={toggling === qr.id || vencido}
                        title={qr.activo ? 'Desactivar' : 'Activar'}
                        className={`flex items-center justify-center w-9 h-9 rounded-xl border transition-colors disabled:opacity-40
                            ${qr.activo
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                                : 'bg-gray-100 border-gray-200 text-gray-400 hover:bg-gray-200'}`}>
                        {qr.activo ? <ToggleRight size={17} /> : <ToggleLeft size={17} />}
                    </button>

                    {!soloConsulta && (
                        <button onClick={() => onEliminar(qr.id)}
                            title="Eliminar QR"
                            className="flex items-center justify-center w-9 h-9 rounded-xl border border-gray-200
                                bg-white text-gray-400 hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-colors">
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

// ─── Modal Ver QR ─────────────────────────────────────────────
function ModalVerQR({ qr, onClose }: { qr: any; onClose: () => void }) {
    const vencido = qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl flex flex-col items-center gap-5">
                <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors">
                    <X size={16} />
                </button>
                <div className="text-center">
                    <p className="font-black text-gray-900 text-lg">
                        {qr.tipo === 'propietario'
                            ? `Torre ${qr.apartamento_torre} · Apto ${qr.apartamento_numero}`
                            : qr.visitante_nombre}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5 capitalize">QR de {qr.tipo}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <QRImage codigo={qr.codigo} size={200} />
                </div>
                {vencido
                    ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700"><Clock size={11} />Vencido</span>
                    : qr.activo
                        ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700"><BadgeCheck size={11} />Activo</span>
                        : <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-500"><ShieldOff size={11} />Inactivo</span>}
                <button
                    onClick={() => {
                        const canvas = document.querySelector('canvas') as HTMLCanvasElement
                        if (canvas) {
                            const a = document.createElement('a')
                            a.download = `qr-${qr.tipo === 'propietario' ? `T${qr.apartamento_torre}-${qr.apartamento_numero}` : qr.visitante_nombre}.png`
                            a.href = canvas.toDataURL()
                            a.click()
                        }
                    }}
                    className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                    <Download size={15} /> Descargar QR
                </button>
            </div>
        </div>
    )
}
