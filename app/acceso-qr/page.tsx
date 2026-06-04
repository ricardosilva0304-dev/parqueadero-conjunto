'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import {
    QrCode, Camera, CheckCircle2, XCircle, AlertTriangle, Clock,
    Car, Users, ShieldOff, RefreshCw, ChevronRight, LogIn, LogOut,
    Building2, Phone, CreditCard, Plus, Trash2, ToggleLeft, ToggleRight,
    User, BadgeCheck, Scan, X, History, Lock, Bike, Search, AlertCircle, DollarSign
} from 'lucide-react'
import {
    validarQR, registrarAccesoQR, getCodigosQR,
    generarQRPropietario, generarQRVisitante, toggleQR, eliminarQR,
    getAccesosQR, getVigilantesQR, getApartamentosConVehiculos
} from './actions'
import type { ResultadoScanQR } from './actions'
import QRCode from 'qrcode'
import { fmtCol } from '@/lib/utils'

// ─── Tipos ────────────────────────────────────────────────────
type Tab = 'escanear' | 'admin' | 'historial'
type PanelAdmin = 'lista' | 'nuevo-propietario' | 'nuevo-visitante'

// ─── Helpers ─────────────────────────────────────────────────
// timeZone: 'America/Bogota' forzado para que la hora sea siempre
// la de Colombia sin importar la zona del navegador o del servidor.
function fmt(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function fmtCorto(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// ─── Componente QR Image ──────────────────────────────────────
function QRImage({ codigo, size = 180 }: { codigo: string; size?: number }) {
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

// ─── Badge de estado QR ───────────────────────────────────────
function BadgeQR({ activo, vencido }: { activo: boolean; vencido: boolean }) {
    if (!activo) return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-500">
            <ShieldOff size={10} /> Desactivado
        </span>
    )
    if (vencido) return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700">
            <Clock size={10} /> Vencido
        </span>
    )
    return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
            <BadgeCheck size={10} /> Activo
        </span>
    )
}

// ─── Select de vigilante reutilizable ─────────────────────────
function SelectVigilante({ vigilantes, value, onChange, label = 'Vigilante', required = false }: {
    vigilantes: { id: string; nombre: string }[]
    value: string
    onChange: (v: string) => void
    label?: string
    required?: boolean
}) {
    return (
        <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                {label} {required && <span className="text-red-400">*</span>}
                {!required && <span className="text-gray-300 font-normal normal-case tracking-normal"> (opc.)</span>}
            </label>
            <select
                value={value}
                onChange={e => onChange(e.target.value)}
                required={required}
                className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900"
            >
                <option value="">Sin asignar</option>
                {vigilantes.map(v => (
                    <option key={v.id} value={v.id}>{v.nombre}</option>
                ))}
            </select>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ════════════════════════════════════════════════════════════════
export default function AccesoQRPage() {
    const [perfil, setPerfil] = useState<any>(null)
    const [cargando, setCargando] = useState(true)
    const [tab, setTab] = useState<Tab>('escanear')
    const router = useRouter()
    const supabaseRef = useRef(createClient())
    const supabase = supabaseRef.current

    useEffect(() => {
        supabase.auth.getSession().then(async ({ data: { session } }) => {
            if (!session) { router.replace('/login'); return }
            const { data } = await supabase.from('perfiles').select('id, nombre, rol').eq('id', session.user.id).single()
            if (data) setPerfil(data)
            setCargando(false)
        })
    }, [])

    if (cargando) return null

    const isAdmin = perfil?.rol === 'admin'
    const isVigilante = perfil?.rol === 'vigilante' || isAdmin

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Acceso QR" />

                <main className="w-full p-4 sm:p-6 lg:p-8 space-y-5 fade-in">

                    {/* Header */}
                    <div className="flex flex-col gap-1">
                        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight flex items-center gap-2">
                            <QrCode size={22} className="text-gray-700" />
                            Acceso mediante Código QR
                        </h1>
                        <p className="text-xs sm:text-sm text-gray-500">
                            Registro y validación de ingreso y salida por código QR
                        </p>
                    </div>

                    {/* Tabs */}
                    <div className="flex gap-1 bg-white border border-gray-100 rounded-xl p-1 shadow-sm w-fit">
                        {isVigilante && (
                            <TabBtn active={tab === 'escanear'} onClick={() => setTab('escanear')} icon={<Scan size={14} />} label="Escanear" />
                        )}
                        {isAdmin && (
                            <TabBtn active={tab === 'admin'} onClick={() => setTab('admin')} icon={<QrCode size={14} />} label="Administrar QR" />
                        )}
                        <TabBtn active={tab === 'historial'} onClick={() => setTab('historial')} icon={<History size={14} />} label="Historial" />
                    </div>

                    {tab === 'escanear' && isVigilante && <PanelEscaneo perfil={perfil} />}
                    {tab === 'admin' && isAdmin && <PanelAdminQR />}
                    {tab === 'historial' && <PanelHistorial isAdmin={isAdmin} />}
                    {tab === 'escanear' && !isVigilante && <AccesoDenegado />}
                    {tab === 'admin' && !isAdmin && <AccesoDenegado />}

                </main>
            </div>
        </div>
    )
}

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
    return (
        <button
            onClick={onClick}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${active
                ? 'bg-gray-900 text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                }`}
        >
            {icon}{label}
        </button>
    )
}

function AccesoDenegado() {
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center">
                <Lock size={20} className="text-red-400" />
            </div>
            <p className="font-semibold text-gray-700">Acceso denegado</p>
            <p className="text-xs text-gray-400 text-center">No tienes permisos para acceder a esta sección.</p>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL DE ESCANEO — Solo vigilantes
// ════════════════════════════════════════════════════════════════
function PanelEscaneo({ perfil }: { perfil: any }) {
    const [modo, setModo] = useState<'idle' | 'camara' | 'resultado'>('idle')
    const [resultado, setResultado] = useState<ResultadoScanQR | null>(null)
    const [procesando, setProcesando] = useState(false)
    const [accionHecha, setAccionHecha] = useState<'entrada' | 'salida' | null>(null)
    const [placaSelec, setPlacaSelec] = useState('')
    const [vigilanteId, setVigilanteId] = useState('')
    const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
    const [pendienteCobro, setPendienteCobro] = useState<{ tipoAcceso: 'salida'; snap: any } | null>(null)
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
            if (videoRef.current) {
                videoRef.current.srcObject = stream
                videoRef.current.play()
            }
            iniciarDeteccionQR()
        } catch {
            setModo('idle')
            alert('No se pudo acceder a la cámara. Verifica los permisos del navegador.')
        }
    }, [])

    const iniciarDeteccionQR = useCallback(() => {
        // @ts-ignore
        if (!('BarcodeDetector' in window)) return
        // @ts-ignore
        const detector = new BarcodeDetector({ formats: ['qr_code'] })
        scanIntervalRef.current = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return
            try {
                const barcodes = await detector.detect(videoRef.current)
                if (barcodes.length > 0) {
                    const codigo = barcodes[0].rawValue
                    detenerCamara()
                    await procesarCodigo(codigo)
                }
            } catch { }
        }, 300)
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
        // Para salidas de visitante, mostrar modal de cobro primero
        if (tipoAcceso === 'salida' && resultado.tipo === 'visitante') {
            setPendienteCobro({ tipoAcceso: 'salida', snap })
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

    useEffect(() => () => detenerCamara(), [detenerCamara])

    return (
        <>
            {errorAcceso && (
                <div className="flex items-center gap-3 px-4 py-3 mb-4 bg-red-50 border border-red-100 rounded-xl">
                    <AlertCircle size={15} className="text-red-400 shrink-0" />
                    <p className="text-sm text-red-600 flex-1">{errorAcceso}</p>
                    <button onClick={() => setErrorAcceso('')} className="text-red-300 hover:text-red-500"><X size={14} /></button>
                </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                {/* En móvil: si hay resultado, mostrarlo primero */}
                {(resultado || procesando) && (
                    <div className="lg:hidden">
                        {procesando && !resultado && (
                            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-3">
                                <div className="w-10 h-10 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
                                <p className="text-sm text-gray-500">Validando código QR…</p>
                            </div>
                        )}
                        {resultado && !resultado.ok && (
                            <ResultadoError resultado={resultado} onReset={() => { setResultado(null); setModo('idle') }} />
                        )}
                        {resultado?.ok && (
                            <ResultadoOK
                                resultado={resultado}
                                accionHecha={accionHecha}
                                placaSelec={placaSelec}
                                onPlacaChange={setPlacaSelec}
                                onRegistrar={registrarAcceso}
                                procesando={procesando}
                                vigilantes={vigilantes}
                                vigilanteId={vigilanteId}
                                onVigilanteChange={setVigilanteId}
                            />
                        )}
                    </div>
                )}

                {/* Columna izquierda — cámara / acciones */}
                <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                        <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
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
                                <div className="flex flex-col items-center gap-4 py-8">
                                    <div className="w-20 h-20 rounded-2xl bg-gray-50 border-2 border-dashed border-gray-200 flex items-center justify-center">
                                        <QrCode size={32} className="text-gray-300" />
                                    </div>
                                    <p className="text-sm text-gray-500 text-center">Abre la cámara para escanear<br />el código QR del usuario</p>
                                    <button
                                        onClick={abrirCamara}
                                        className="flex items-center gap-2 px-5 py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors shadow-sm"
                                    >
                                        <Camera size={16} /> Abrir cámara
                                    </button>
                                    <div className="w-full pt-4 border-t border-gray-100">
                                        <p className="text-[10px] text-gray-400 text-center mb-3 uppercase tracking-wider font-semibold">o ingresar código manualmente</p>
                                        <InputManual onSubmit={procesarCodigo} />
                                    </div>
                                </div>
                            )}

                            {modo === 'camara' && (
                                <div className="relative">
                                    <video
                                        ref={videoRef}
                                        className="w-full rounded-xl bg-black aspect-video object-cover"
                                        muted playsInline
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                        <div className="w-48 h-48 relative">
                                            <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
                                            <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
                                            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
                                            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
                                            <div className="absolute inset-x-4 top-1/2 h-0.5 bg-emerald-400/80 animate-pulse" />
                                        </div>
                                    </div>
                                    <p className="text-center text-xs text-white/70 mt-2">Apunta la cámara al código QR</p>

                                    {!('BarcodeDetector' in (typeof window !== 'undefined' ? window : {})) && (
                                        <div className="mt-3 p-3 bg-amber-50 rounded-xl">
                                            <p className="text-xs text-amber-700 text-center font-medium">
                                                Tu navegador no soporta detección automática.<br />Ingresa el código manualmente abajo.
                                            </p>
                                            <div className="mt-2">
                                                <InputManual onSubmit={async (c) => { detenerCamara(); await procesarCodigo(c) }} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {modo === 'resultado' && (
                                <div className="flex flex-col items-center gap-3 py-3">
                                    <button
                                        onClick={() => { setModo('idle'); setResultado(null); setAccionHecha(null) }}
                                        className="flex items-center gap-2 text-xs text-gray-400 hover:text-gray-700 transition-colors"
                                    >
                                        <RefreshCw size={13} /> Escanear otro código
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                </div>

                {/* Columna derecha — resultado (oculta en móvil, se muestra arriba) */}
                <div className="hidden lg:block">
                    {procesando && !resultado && (
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-3">
                            <div className="w-10 h-10 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
                            <p className="text-sm text-gray-500">Validando código QR…</p>
                        </div>
                    )}

                    {resultado && !resultado.ok && (
                        <ResultadoError resultado={resultado} onReset={() => { setResultado(null); setModo('idle') }} />
                    )}

                    {resultado?.ok && (
                        <ResultadoOK
                            resultado={resultado}
                            accionHecha={accionHecha}
                            placaSelec={placaSelec}
                            onPlacaChange={setPlacaSelec}
                            onRegistrar={registrarAcceso}
                            procesando={procesando}
                            vigilantes={vigilantes}
                            vigilanteId={vigilanteId}
                            onVigilanteChange={setVigilanteId}
                        />
                    )}

                    {!resultado && !procesando && (
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-3 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-gray-50 flex items-center justify-center">
                                <Scan size={24} className="text-gray-200" />
                            </div>
                            <p className="text-sm font-medium text-gray-700">Esperando escaneo</p>
                            <p className="text-xs text-gray-400">El resultado de la validación<br />aparecerá aquí</p>
                        </div>
                    )}
                </div>
            </div>

            {/* ✅ FIX: Modal de cobro movido FUERA del grid pero DENTRO del fragment <>
                Corrección: paréntesis balanceados, bloque dentro del return JSX */}
            {pendienteCobro && resultado?.ok && (
                <ModalCobroQR
                    snap={pendienteCobro.snap}
                    config={config}
                    ultimaEntrada={resultado.ultimoAcceso}
                    onConfirm={(estado, valor, motivo) =>
                        ejecutarRegistro('salida', pendienteCobro.snap, estado, valor, motivo)
                    }
                    onClose={() => setPendienteCobro(null)}
                />
            )}
        </>
    )
}

// ─── Input manual de código ───────────────────────────────────
function InputManual({ onSubmit }: { onSubmit: (codigo: string) => void }) {
    const [val, setVal] = useState('')
    return (
        <div className="flex gap-2">
            <input
                value={val}
                onChange={e => setVal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && val.trim()) { onSubmit(val.trim()); setVal('') } }}
                placeholder="Pegar o escribir código…"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors"
            />
            <button
                onClick={() => { if (val.trim()) { onSubmit(val.trim()); setVal('') } }}
                className="px-3 py-2 bg-gray-900 text-white rounded-lg text-xs font-semibold hover:bg-gray-800 transition-colors"
            >
                Validar
            </button>
        </div>
    )
}

// ─── Modal cobro QR salida ──────────────────────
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

    const calcularValor = () => {
        if (!ultimaEntrada?.fecha_acceso || !config) return 0
        const mins = Math.floor((Date.now() - new Date(ultimaEntrada.fecha_acceso).getTime()) / 60000)
        const horas = mins / 60
        if (horas <= 2) return 0
        const bloques = Math.ceil(horas / 12)
        const tarifa = snap.tipo_vehiculo === 'moto' ? config.tarifa_moto : config.tarifa_carro
        return bloques * tarifa
    }
    const valor = calcularValor()

    const formatPesos = (n: number) =>
        new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)

    const handleConfirm = async () => {
        if (!opcion) return
        if (opcion === 'pendiente' && !motivo.trim()) return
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
                        <h2 className="font-semibold text-gray-900 text-base">Registrar salida</h2>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {snap.visitante_nombre} &middot; <span className="font-bold text-gray-700">{snap.placa}</span>
                            {valor > 0 && <> &middot; <span className="font-bold text-gray-700">{formatPesos(valor)}</span></>}
                            {valor === 0 && <span className="text-emerald-600 font-medium"> &middot; Gratis</span>}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700">
                        <X size={18} />
                    </button>
                </div>

                <div className="px-5 py-5 space-y-3">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">¿Como quedo el pago?</p>

                    <button onClick={() => setOpcion('pagado')}
                        className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                            ${opcion === 'pagado' ? 'border-emerald-400 bg-emerald-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opcion === 'pagado' ? 'bg-emerald-100' : 'bg-gray-100'}`}>
                            <CheckCircle2 size={20} className={opcion === 'pagado' ? 'text-emerald-600' : 'text-gray-400'} />
                        </div>
                        <div>
                            <p className={`font-semibold text-sm ${opcion === 'pagado' ? 'text-emerald-800' : 'text-gray-800'}`}>Pago de inmediato</p>
                            <p className="text-xs text-gray-400 mt-0.5">El visitante cancelo el valor al salir</p>
                        </div>
                        {opcion === 'pagado' && <div className="ml-auto w-4 h-4 rounded-full bg-emerald-500 shrink-0" />}
                    </button>

                    <button onClick={() => setOpcion('pendiente')}
                        className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                            ${opcion === 'pendiente' ? 'border-amber-400 bg-amber-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opcion === 'pendiente' ? 'bg-amber-100' : 'bg-gray-100'}`}>
                            <AlertCircle size={20} className={opcion === 'pendiente' ? 'text-amber-600' : 'text-gray-400'} />
                        </div>
                        <div>
                            <p className={`font-semibold text-sm ${opcion === 'pendiente' ? 'text-amber-800' : 'text-gray-800'}`}>Quedo pendiente</p>
                            <p className="text-xs text-gray-400 mt-0.5">El pago se realizara despues</p>
                        </div>
                        {opcion === 'pendiente' && <div className="ml-auto w-4 h-4 rounded-full bg-amber-500 shrink-0" />}
                    </button>

                    {opcion === 'pendiente' && (
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                                Motivo <span className="text-red-400">*</span>
                            </label>
                            <input
                                value={motivo}
                                onChange={e => setMotivo(e.target.value)}
                                placeholder="Ej: Residente, acuerdo de pago..."
                                className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900"
                            />
                        </div>
                    )}

                    <button
                        onClick={handleConfirm}
                        disabled={!opcion || loading || (opcion === 'pendiente' && !motivo.trim())}
                        className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {loading
                            ? <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Registrando...</>
                            : 'Confirmar salida'
                        }
                    </button>
                </div>
            </div>
        </div>
    )
}

// ─── Resultado de error ───────────────────────────────────────
function ResultadoError({ resultado, onReset }: { resultado: any; onReset: () => void }) {
    const iconos: Record<string, React.ReactNode> = {
        INVALIDO: <XCircle size={24} className="text-red-500" />,
        INACTIVO: <ShieldOff size={24} className="text-gray-500" />,
        VENCIDO: <Clock size={24} className="text-amber-500" />,
        ERROR: <AlertTriangle size={24} className="text-red-400" />,
    }
    const colores: Record<string, string> = {
        INVALIDO: 'border-red-100 bg-red-50',
        INACTIVO: 'border-gray-200 bg-gray-50',
        VENCIDO: 'border-amber-100 bg-amber-50',
        ERROR: 'border-red-100 bg-red-50',
    }
    const codigo = resultado.codigo_error || 'ERROR'

    return (
        <div className={`rounded-2xl border shadow-sm p-6 flex flex-col items-center gap-4 ${colores[codigo]}`}>
            <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center shadow-sm">
                {iconos[codigo]}
            </div>
            <div className="text-center">
                <p className="font-bold text-gray-900 text-base">Acceso denegado</p>
                <p className="text-sm text-gray-600 mt-1">{resultado.error}</p>
            </div>
            <div className="flex flex-col gap-2 w-full pt-2">
                {codigo === 'INVALIDO' && <InfoChip icon={<XCircle size={12} />} label="Código no registrado en el sistema" color="red" />}
                {codigo === 'INACTIVO' && <InfoChip icon={<ShieldOff size={12} />} label="El administrador desactivó este QR" color="gray" />}
                {codigo === 'VENCIDO' && <InfoChip icon={<Clock size={12} />} label="La fecha de vigencia ha expirado" color="amber" />}
            </div>
            <button onClick={onReset}
                className="mt-1 flex items-center gap-2 text-xs text-gray-500 hover:text-gray-800 transition-colors">
                <RefreshCw size={13} /> Escanear otro
            </button>
        </div>
    )
}

// ─── Resultado OK ─────────────────────────────────────────────
function ResultadoOK({ resultado, accionHecha, placaSelec, onPlacaChange, onRegistrar, procesando, vigilantes, vigilanteId, onVigilanteChange }: {
    resultado: ResultadoScanQR & { ok: true }
    accionHecha: 'entrada' | 'salida' | null
    placaSelec: string
    onPlacaChange: (p: string) => void
    onRegistrar: (tipo: 'entrada' | 'salida') => void
    procesando: boolean
    vigilantes: { id: string; nombre: string }[]
    vigilanteId: string
    onVigilanteChange: (id: string) => void
}) {
    const esPropietario = resultado.tipo === 'propietario'
    const ultimoTipo = resultado.ultimoAcceso?.tipo_acceso
    const sugerido: 'entrada' | 'salida' = ultimoTipo === 'entrada' ? 'salida' : 'entrada'

    if (accionHecha) {
        return (
            <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6 flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                    <CheckCircle2 size={26} className="text-emerald-500" />
                </div>
                <p className="font-bold text-gray-900 text-base">
                    {accionHecha === 'entrada' ? '¡Entrada registrada!' : '¡Salida registrada!'}
                </p>
                <p className="text-xs text-gray-500 text-center">
                    {esPropietario
                        ? `Propietario: ${resultado.apartamento?.titular_nombre}`
                        : `Visitante: ${resultado.qr.visitante_nombre}`}
                </p>
                <p className="text-[10px] text-gray-400">{fmtCol(new Date().toISOString())}</p>
                <p className="text-[10px] text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
                    ✓ Registro sincronizado en sección Visitantes
                </p>
            </div>
        )
    }

    return (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
            <div className={`px-5 py-4 flex items-center gap-3 ${esPropietario ? 'bg-blue-50 border-b border-blue-100' : 'bg-violet-50 border-b border-violet-100'}`}>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${esPropietario ? 'bg-blue-100' : 'bg-violet-100'}`}>
                    {esPropietario ? <Building2 size={18} className="text-blue-600" /> : <User size={18} className="text-violet-600" />}
                </div>
                <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {esPropietario ? 'Propietario / Residente' : 'Visitante autorizado'}
                    </p>
                    <p className="font-bold text-gray-900 text-sm leading-tight">
                        {esPropietario ? resultado.apartamento?.titular_nombre || '—' : resultado.qr.visitante_nombre}
                    </p>
                </div>
                <BadgeCheck size={18} className="ml-auto text-emerald-500 shrink-0" />
            </div>

            <div className="p-5 space-y-4">
                {esPropietario && (
                    <>
                        <div className="grid grid-cols-2 gap-2">
                            <InfoChip icon={<Building2 size={12} />} label={`Torre ${resultado.qr.apartamento_torre} · Apto ${resultado.qr.apartamento_numero}`} />
                            {resultado.apartamento?.titular_telefono && (
                                <InfoChip icon={<Phone size={12} />} label={resultado.apartamento.titular_telefono} />
                            )}
                        </div>
                        {resultado.qr.visitante_nombre && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-xl">
                                <User size={13} className="text-amber-500 shrink-0" />
                                <p className="text-xs text-amber-700"><span className="font-semibold">Arrendatario:</span> {resultado.qr.visitante_nombre}</p>
                            </div>
                        )}
                        {resultado.vehiculos.length > 0 && (
                            <div>
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">Vehículos registrados</p>
                                <div className="space-y-1.5">
                                    {resultado.vehiculos.map(v => (
                                        <button
                                            key={v.placa}
                                            onClick={() => onPlacaChange(v.placa)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${placaSelec === v.placa
                                                ? 'border-emerald-400 bg-emerald-50'
                                                : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                                                }`}
                                        >
                                            <Car size={15} className={placaSelec === v.placa ? 'text-emerald-600' : 'text-gray-400'} />
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-sm text-gray-900">{v.placa}</p>
                                                <p className="text-[10px] text-gray-400 capitalize">{v.tipo_vehiculo} · {v.relacion}</p>
                                            </div>
                                            {v.descripcion && <p className="text-[10px] text-gray-400 truncate">{v.descripcion}</p>}
                                            {placaSelec === v.placa && <div className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />}
                                        </button>
                                    ))}
                                </div>
                                {resultado.vehiculos.length > 1 && !placaSelec && (
                                    <p className="text-[10px] text-amber-600 mt-1.5">Selecciona el vehículo que ingresa/sale</p>
                                )}
                            </div>
                        )}
                    </>
                )}

                {!esPropietario && (
                    <div className="space-y-2">
                        {resultado.qr.visitante_celular && (
                            <InfoChip icon={<Phone size={12} />} label={resultado.qr.visitante_celular} />
                        )}
                        {resultado.qr.visita_a && (
                            <InfoChip icon={<Building2 size={12} />} label={`Visita a: ${resultado.qr.visita_a}`} />
                        )}
                        {resultado.qr.tipo_vehiculo && (
                            <InfoChip
                                icon={resultado.qr.tipo_vehiculo === 'moto' ? <Bike size={12} /> : <Car size={12} />}
                                label={`${resultado.qr.tipo_vehiculo}${resultado.qr.placa ? ` · ${resultado.qr.placa}` : ''}`}
                            />
                        )}
                    </div>
                )}

                {resultado.ultimoAcceso && (
                    <div className="flex items-center gap-2 text-[10px] text-gray-400 pt-1">
                        <Clock size={11} />
                        <span>Último: {resultado.ultimoAcceso.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'} · {fmtCorto(resultado.ultimoAcceso.fecha_acceso)}</span>
                    </div>
                )}

                {/* Selector de vigilante — obligatorio */}
                <div className="border border-gray-200 rounded-xl p-3 bg-gray-50">
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                        Vigilante que registra <span className="text-red-400">*</span>
                    </label>
                    <select
                        value={vigilanteId}
                        onChange={e => onVigilanteChange(e.target.value)}
                        className={`w-full px-3 py-2.5 text-sm rounded-lg border focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors
                            ${!vigilanteId ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}
                    >
                        <option value="">-- Selecciona tu nombre --</option>
                        {vigilantes.map(v => (
                            <option key={v.id} value={v.id}>{v.nombre}</option>
                        ))}
                    </select>
                    {!vigilanteId && (
                        <p className="text-[10px] text-red-500 mt-1">Debes seleccionar tu nombre para continuar</p>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                        onClick={() => onRegistrar('entrada')}
                        disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all
              ${sugerido === 'entrada'
                                ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <LogIn size={15} /> Entrada
                    </button>
                    <button
                        onClick={() => onRegistrar('salida')}
                        disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all
              ${sugerido === 'salida'
                                ? 'bg-gray-900 text-white hover:bg-gray-800 shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <LogOut size={15} /> Salida
                    </button>
                </div>

                {sugerido && (
                    <p className="text-[10px] text-center text-gray-400">
                        Acción sugerida: <span className="font-semibold text-gray-600">{sugerido}</span>
                    </p>
                )}
            </div>
        </div>
    )
}

function InfoChip({ icon, label, color }: { icon: React.ReactNode; label: string; color?: 'red' | 'amber' | 'gray' | 'blue' }) {
    const cls = {
        red: 'bg-red-50 text-red-700',
        amber: 'bg-amber-50 text-amber-700',
        gray: 'bg-gray-50 text-gray-600',
        blue: 'bg-blue-50 text-blue-700',
    }
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${cls[color || 'gray']}`}>
            {icon} {label}
        </span>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL ADMIN — Gestión de QRs
// ════════════════════════════════════════════════════════════════
function PanelAdminQR() {
    const [panel, setPanel] = useState<PanelAdmin>('lista')
    const [qrs, setQrs] = useState<any[]>([])
    const [cargando, setCargando] = useState(true)
    const [qrSelec, setQrSelec] = useState<any | null>(null)
    const [toggling, setToggling] = useState<string | null>(null)
    const [eliminando, setEliminando] = useState<string | null>(null)
    const [confirmElim, setConfirmElim] = useState<string | null>(null)

    const cargar = useCallback(async () => {
        setCargando(true)
        try { setQrs(await getCodigosQR()) } catch { }
        setCargando(false)
    }, [])

    useEffect(() => { cargar() }, [cargar])

    const supabaseRef = useRef(createClient())
    useEffect(() => {
        const supabase = supabaseRef.current
        const ch = supabase.channel('admin_qr_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'codigos_qr' }, cargar)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [cargar])

    const handleToggle = async (id: string, activo: boolean) => {
        setToggling(id)
        try { await toggleQR(id, !activo); await cargar() } catch (e: any) { alert(e.message) }
        setToggling(null)
    }

    const handleEliminar = async (id: string) => {
        setEliminando(id)
        try { await eliminarQR(id); setConfirmElim(null); await cargar() } catch (e: any) { alert(e.message) }
        setEliminando(null)
    }

    const propietarios = qrs.filter(q => q.tipo === 'propietario')
    const visitantes = qrs.filter(q => q.tipo === 'visitante')

    if (panel === 'nuevo-propietario') {
        return <FormNuevoQRPropietario onBack={() => { setPanel('lista'); cargar() }} />
    }
    if (panel === 'nuevo-visitante') {
        return <FormNuevoQRVisitante onBack={() => { setPanel('lista'); cargar() }} />
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap gap-3">
                <button onClick={() => setPanel('nuevo-propietario')}
                    className="flex items-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors shadow-sm">
                    <Plus size={15} /> QR Propietario
                </button>
                <button onClick={() => setPanel('nuevo-visitante')}
                    className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors shadow-sm">
                    <Plus size={15} /> QR Visitante
                </button>
                <button onClick={cargar}
                    className="flex items-center gap-2 px-3 py-2.5 bg-white border border-gray-200 text-gray-500 rounded-xl text-sm hover:bg-gray-50 transition-colors">
                    <RefreshCw size={14} />
                </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { label: 'Total QRs', value: qrs.length, icon: <QrCode size={16} />, color: 'text-gray-600' },
                    { label: 'Propietarios', value: propietarios.length, icon: <Building2 size={16} />, color: 'text-blue-500' },
                    { label: 'Visitantes', value: visitantes.length, icon: <User size={16} />, color: 'text-violet-500' },
                    { label: 'Activos', value: qrs.filter(q => q.activo).length, icon: <BadgeCheck size={16} />, color: 'text-emerald-500' },
                ].map(s => (
                    <div key={s.label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex items-center gap-3">
                        <span className={s.color}>{s.icon}</span>
                        <div>
                            <p className="text-xs text-gray-400">{s.label}</p>
                            <p className="text-xl font-black text-gray-900 tabular-nums">{s.value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {cargando ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-8 flex items-center justify-center">
                    <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-700 rounded-full animate-spin" />
                </div>
            ) : (
                <div className="space-y-4">
                    {propietarios.length > 0 && (
                        <SeccionQR titulo="Propietarios" icon={<Building2 size={14} />}
                            items={propietarios} onToggle={handleToggle} toggling={toggling}
                            onVer={setQrSelec} onEliminar={setConfirmElim} />
                    )}
                    {visitantes.length > 0 && (
                        <SeccionQR titulo="Visitantes" icon={<User size={14} />}
                            items={visitantes} onToggle={handleToggle} toggling={toggling}
                            onVer={setQrSelec} onEliminar={setConfirmElim} />
                    )}
                    {qrs.length === 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 flex flex-col items-center gap-3">
                            <QrCode size={32} className="text-gray-200" />
                            <p className="text-sm font-semibold text-gray-500">No hay códigos QR generados</p>
                            <p className="text-xs text-gray-400">Crea el primer QR usando los botones de arriba</p>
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
                            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center">
                                <Trash2 size={18} className="text-red-500" />
                            </div>
                            <div>
                                <p className="font-semibold text-gray-900">Eliminar QR</p>
                                <p className="text-xs text-gray-400">Esta acción no se puede deshacer</p>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setConfirmElim(null)}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancelar
                            </button>
                            <button
                                onClick={() => handleEliminar(confirmElim)}
                                disabled={eliminando === confirmElim}
                                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-colors disabled:opacity-60"
                            >
                                {eliminando === confirmElim ? 'Eliminando…' : 'Sí, eliminar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

function SeccionQR({ titulo, icon, items, onToggle, toggling, onVer, onEliminar }: any) {
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3.5 border-b border-gray-50">
                <span className="text-gray-400">{icon}</span>
                <h3 className="font-semibold text-gray-900 text-sm">{titulo}</h3>
                <span className="ml-auto text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{items.length}</span>
            </div>
            <div className="divide-y divide-gray-50">
                {items.map((q: any) => {
                    const vencido = q.fecha_vencimiento && new Date(q.fecha_vencimiento) < new Date()
                    return (
                        <div key={q.id} className="flex items-center gap-3 px-5 py-3.5">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-semibold text-sm text-gray-900 truncate">
                                        {q.tipo === 'propietario'
                                            ? `T${q.apartamento_torre}-${q.apartamento_numero}`
                                            : q.visitante_nombre}
                                    </p>
                                    <BadgeQR activo={q.activo} vencido={!!vencido} />
                                </div>
                                <p className="text-[10px] text-gray-400 mt-0.5">
                                    {q.tipo === 'propietario' && q.visitante_nombre ? `Arrendatario: ${q.visitante_nombre}` : ''}
                                    {q.tipo === 'visitante' && q.visita_a ? `Visita: ${q.visita_a}` : ''}
                                    {' '}· Creado {fmtCorto(q.created_at)}
                                </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button onClick={() => onVer(q)}
                                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors" title="Ver QR">
                                    <QrCode size={15} />
                                </button>
                                <button
                                    onClick={() => onToggle(q.id, q.activo)}
                                    disabled={toggling === q.id}
                                    className={`p-2 rounded-lg transition-colors ${q.activo ? 'text-emerald-500 hover:bg-emerald-50' : 'text-gray-400 hover:bg-gray-50'} disabled:opacity-50`}
                                    title={q.activo ? 'Desactivar' : 'Activar'}
                                >
                                    {q.activo ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                                </button>
                                <button onClick={() => onEliminar(q.id)}
                                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Eliminar">
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

function ModalVerQR({ qr, onClose }: { qr: any; onClose: () => void }) {
    const codigoQR = qr.codigo
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center gap-5">
                <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                    <X size={16} />
                </button>
                <div>
                    <p className="font-bold text-gray-900 text-center text-base">
                        {qr.tipo === 'propietario'
                            ? `Torre ${qr.apartamento_torre} · Apto ${qr.apartamento_numero}`
                            : qr.visitante_nombre}
                    </p>
                    <p className="text-xs text-gray-400 text-center mt-0.5 capitalize">QR de {qr.tipo}</p>
                </div>
                <div className="p-3 bg-white rounded-2xl shadow-inner border border-gray-100">
                    <QRImage codigo={codigoQR} size={200} />
                </div>
                <p className="text-[10px] text-gray-300 font-mono break-all text-center">{codigoQR.slice(0, 16)}…</p>
                <BadgeQR activo={qr.activo} vencido={qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()} />
                {qr.fecha_vencimiento && (
                    <p className="text-[10px] text-gray-400">Vence: {fmt(qr.fecha_vencimiento)}</p>
                )}
                <button
                    onClick={() => {
                        const canvas = document.querySelector('canvas') as HTMLCanvasElement
                        if (canvas) {
                            const a = document.createElement('a')
                            a.download = `qr-${qr.tipo}-${qr.apartamento_torre || qr.visitante_nombre}.png`
                            a.href = canvas.toDataURL()
                            a.click()
                        }
                    }}
                    className="w-full py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
                >
                    Descargar QR
                </button>
            </div>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// FORMULARIO QR PROPIETARIO
// ════════════════════════════════════════════════════════════════
function FormNuevoQRPropietario({ onBack }: { onBack: () => void }) {
    const [torre, setTorre] = useState('')
    const [numero, setNumero] = useState('')
    const [vencimiento, setVencimiento] = useState('')
    const [notas, setNotas] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [qrGenerado, setQrGenerado] = useState<any>(null)
    const [busquedaApto, setBusquedaApto] = useState('')
    const [apartamentos, setApartamentos] = useState<any[]>([])
    const [vehiculos, setVehiculos] = useState<any[]>([])
    const [filtroVehiculo, setFiltroVehiculo] = useState<'todos' | 'carro' | 'moto' | 'bicicleta'>('todos')
    const [aptoSelec, setAptoSelec] = useState<any | null>(null)
    const [cargandoDatos, setCargandoDatos] = useState(true)
    const [nombreArrendatario, setNombreArrendatario] = useState('')
    const [hayArrendatario, setHayArrendatario] = useState(false)

    useEffect(() => {
        getApartamentosConVehiculos()
            .then(({ apartamentos, vehiculos }) => {
                setApartamentos(apartamentos)
                setVehiculos(vehiculos)
            })
            .catch(() => { })
            .finally(() => setCargandoDatos(false))
    }, [])

    const aptosFiltrados = apartamentos.filter(a => {
        if (!busquedaApto.trim()) return true
        const q = busquedaApto.toLowerCase()
        return (
            a.titular_nombre?.toLowerCase().includes(q) ||
            `t${a.torre}-${a.numero}`.includes(q) ||
            `${a.torre}${a.numero}`.includes(q) ||
            `${a.torre}-${a.numero}`.includes(q)
        )
    })

    const vehiculosDelApto = vehiculos.filter(v =>
        aptoSelec && v.torre === aptoSelec.torre && v.numero === aptoSelec.numero
    )

    const vehiculosFiltrados = vehiculosDelApto.filter(v =>
        filtroVehiculo === 'todos' ? true : v.tipo_vehiculo === filtroVehiculo
    )

    const conteoVeh = {
        todos: vehiculosDelApto.length,
        carro: vehiculosDelApto.filter(v => v.tipo_vehiculo === 'carro').length,
        moto: vehiculosDelApto.filter(v => v.tipo_vehiculo === 'moto').length,
        bicicleta: vehiculosDelApto.filter(v => v.tipo_vehiculo === 'bicicleta').length,
    }

    const seleccionarApto = (a: any) => {
        setAptoSelec(a)
        setTorre(a.torre)
        setNumero(a.numero)
        setBusquedaApto('')
        setFiltroVehiculo('todos')
        // Detectar si algún vehículo del apto es de arrendatario
        const vehs = vehiculos.filter(v => v.torre === a.torre && v.numero === a.numero)
        setHayArrendatario(vehs.some((v: any) => v.relacion === 'arrendatario'))
        setNombreArrendatario('')
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!torre || !numero.trim()) { setError('Selecciona un apartamento.'); return }
        setLoading(true); setError('')
        try {
            const data = await generarQRPropietario({ torre, numero: numero.trim(), nombre_arrendatario: nombreArrendatario || undefined, fecha_vencimiento: vencimiento || undefined, notas: notas || undefined })
            setQrGenerado(data)
        } catch (err: any) { setError(err.message) }
        setLoading(false)
    }

    if (qrGenerado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-5">
                <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                    <CheckCircle2 size={26} className="text-emerald-500" />
                </div>
                <div className="text-center">
                    <p className="font-bold text-gray-900 text-base">¡QR generado exitosamente!</p>
                    <p className="text-xs text-gray-500 mt-1">Torre {torre} · Apartamento {numero}</p>
                    {aptoSelec?.titular_nombre && <p className="text-xs text-gray-400 mt-0.5">{aptoSelec.titular_nombre}</p>}
                    {nombreArrendatario && <p className="text-xs text-amber-600 mt-0.5">Arrendatario: {nombreArrendatario}</p>}
                </div>
                <div className="p-3 bg-white rounded-2xl shadow-inner border border-gray-100">
                    <QRImage codigo={qrGenerado.codigo} size={180} />
                </div>
                <div className="flex gap-2 w-full">
                    <button onClick={onBack}
                        className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                        Ver lista
                    </button>
                    <button
                        onClick={() => {
                            const canvas = document.querySelector('canvas') as HTMLCanvasElement
                            if (canvas) {
                                const a = document.createElement('a')
                                a.download = `qr-propietario-T${torre}-${numero}.png`
                                a.href = canvas.toDataURL()
                                a.click()
                            }
                        }}
                        className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
                    >
                        Descargar QR
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden max-w-2xl">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-50">
                <button onClick={onBack} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors">
                    <ChevronRight size={16} className="rotate-180" />
                </button>
                <div>
                    <h2 className="font-semibold text-gray-900 text-sm">Nuevo QR — Propietario</h2>
                    <p className="text-xs text-gray-400">Selecciona el apartamento y genera el código QR</p>
                </div>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-5">
                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                        Apartamento <span className="text-red-400">*</span>
                    </label>
                    {aptoSelec ? (
                        <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                                <Building2 size={15} className="text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-semibold text-emerald-800 text-sm">{aptoSelec.titular_nombre}</p>
                                <p className="text-xs text-emerald-600">Torre {aptoSelec.torre} · Apto {aptoSelec.numero}</p>
                            </div>
                            <button type="button" onClick={() => { setAptoSelec(null); setTorre(''); setNumero('') }}
                                className="p-1.5 text-emerald-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-100 transition-colors">
                                <X size={14} />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                                <input
                                    value={busquedaApto}
                                    onChange={e => setBusquedaApto(e.target.value)}
                                    placeholder="Buscar por nombre o número de apto..."
                                    className="w-full pl-9 pr-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900"
                                />
                            </div>
                            {cargandoDatos ? (
                                <div className="flex items-center justify-center py-4">
                                    <div className="w-5 h-5 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin" />
                                </div>
                            ) : (
                                <div className="max-h-48 overflow-y-auto border border-gray-100 rounded-xl divide-y divide-gray-50">
                                    {aptosFiltrados.slice(0, 20).map(a => (
                                        <button
                                            key={`${a.torre}-${a.numero}`}
                                            type="button"
                                            onClick={() => seleccionarApto(a)}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                                        >
                                            <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                                                <Building2 size={13} className="text-gray-500" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold text-gray-900 truncate">{a.titular_nombre || 'Sin propietario'}</p>
                                                <p className="text-xs text-gray-400">Torre {a.torre} · Apto {a.numero}</p>
                                            </div>
                                            <span className="text-[10px] text-gray-300 shrink-0">
                                                {vehiculos.filter(v => v.torre === a.torre && v.numero === a.numero).length} veh.
                                            </span>
                                        </button>
                                    ))}
                                    {aptosFiltrados.length === 0 && (
                                        <div className="py-6 text-center text-xs text-gray-400">No se encontraron apartamentos</div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {aptoSelec && vehiculosDelApto.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest">
                                Vehículos registrados
                            </label>
                            <div className="flex gap-1">
                                {(['todos', 'carro', 'moto', 'bicicleta'] as const).map(tipo => (
                                    conteoVeh[tipo] > 0 || tipo === 'todos' ? (
                                        <button
                                            key={tipo}
                                            type="button"
                                            onClick={() => setFiltroVehiculo(tipo)}
                                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all capitalize ${filtroVehiculo === tipo
                                                ? 'bg-gray-900 text-white'
                                                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                                }`}
                                        >
                                            {tipo === 'todos' ? `Todos (${conteoVeh.todos})` : `${tipo} (${conteoVeh[tipo]})`}
                                        </button>
                                    ) : null
                                ))}
                            </div>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {vehiculosFiltrados.map(v => (
                                <div key={v.placa} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                                        {v.tipo_vehiculo === 'moto' ? <Bike size={13} className="text-gray-500" /> :
                                            v.tipo_vehiculo === 'bicicleta' ? <Bike size={13} className="text-emerald-500" /> :
                                                <Car size={13} className="text-gray-500" />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-bold text-sm text-gray-900">{v.placa}</p>
                                        <p className="text-[10px] text-gray-400 capitalize">{v.tipo_vehiculo} · {v.relacion}{v.descripcion ? ` · ${v.descripcion}` : ''}</p>
                                    </div>
                                </div>
                            ))}
                            {vehiculosFiltrados.length === 0 && (
                                <div className="py-4 text-center text-xs text-gray-400">No hay vehículos de este tipo</div>
                            )}
                        </div>
                    </div>
                )}

                {aptoSelec && vehiculosDelApto.length === 0 && (
                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                        <p className="text-xs text-amber-700">Este apartamento no tiene vehículos registrados. El QR se generará sin vehículos asociados.</p>
                    </div>
                )}

                {hayArrendatario && (
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                            Nombre del arrendatario <span className="text-amber-500">*</span>
                        </label>
                        <p className="text-[11px] text-amber-600 mb-2">
                            Este apartamento tiene vehículos de arrendatario. Ingresa el nombre de quien usará el QR.
                        </p>
                        <input
                            value={nombreArrendatario}
                            onChange={e => setNombreArrendatario(e.target.value)}
                            placeholder="Ej: Juan Pérez"
                            className="w-full px-3 py-3 text-sm rounded-lg border border-amber-200 focus:outline-none focus:border-amber-400 bg-amber-50 placeholder:text-amber-300 text-gray-900"
                        />
                    </div>
                )}

                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Fecha de vencimiento (opcional)</label>
                    <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                        className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900" />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Notas internas (opcional)</label>
                    <input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones…"
                        className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900" />
                </div>
                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 rounded-xl">
                        <XCircle size={14} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600">{error}</p>
                    </div>
                )}
                <button type="submit" disabled={loading || !aptoSelec}
                    className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                    {loading ? <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Generando…</> : <><QrCode size={15} /> Generar QR</>}
                </button>
            </form>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// FORMULARIO QR VISITANTE
// ════════════════════════════════════════════════════════════════
function FormNuevoQRVisitante({ onBack }: { onBack: () => void }) {
    const [nombre, setNombre] = useState('')
    const [celular, setCelular] = useState('')
    const [visitaA, setVisitaA] = useState('')
    const [busquedaApto, setBusquedaApto] = useState('')
    const [aptoSelec, setAptoSelec] = useState<any | null>(null)
    const [placa, setPlaca] = useState('')
    const [tipoVehiculo, setTipoVehiculo] = useState<'carro' | 'moto' | 'bicicleta'>('carro')
    const [vencimiento, setVencimiento] = useState('')
    const [notas, setNotas] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [qrGenerado, setQrGenerado] = useState<any>(null)
    const [apartamentos, setApartamentos] = useState<any[]>([])
    const [cargandoAptos, setCargandoAptos] = useState(true)

    useEffect(() => {
        getApartamentosConVehiculos()
            .then(({ apartamentos }) => setApartamentos(apartamentos))
            .catch(() => { })
            .finally(() => setCargandoAptos(false))
    }, [])

    const aptosFiltrados = apartamentos.filter(a => {
        if (!busquedaApto.trim()) return true
        const q = busquedaApto.toLowerCase()
        return (
            a.titular_nombre?.toLowerCase().includes(q) ||
            `t${a.torre}-${a.numero}`.includes(q) ||
            `${a.torre}${a.numero}`.includes(q) ||
            `${a.torre}-${a.numero}`.includes(q)
        )
    })

    const seleccionarApto = (a: any) => {
        setAptoSelec(a)
        setVisitaA(`T${a.torre} Apto ${a.numero} - ${a.titular_nombre}`)
        setBusquedaApto('')
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!nombre.trim()) { setError('El nombre del visitante es obligatorio.'); return }
        setLoading(true); setError('')
        try {
            const data = await generarQRVisitante({
                visitante_nombre: nombre,
                visitante_celular: celular || undefined,
                visita_a: visitaA || undefined,
                tipo_vehiculo: tipoVehiculo,
                placa: placa || undefined,
                fecha_vencimiento: vencimiento || undefined,
                notas: notas || undefined
            })
            setQrGenerado(data)
        } catch (err: any) { setError(err.message) }
        setLoading(false)
    }

    if (qrGenerado) {
        return (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col items-center gap-5">
                <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                    <CheckCircle2 size={26} className="text-emerald-500" />
                </div>
                <div className="text-center">
                    <p className="font-bold text-gray-900 text-base">¡QR de visitante generado!</p>
                    <p className="text-xs text-gray-500 mt-1">{nombre}</p>
                    {visitaA && <p className="text-xs text-gray-400 mt-0.5">{visitaA}</p>}
                </div>
                <div className="p-3 bg-white rounded-2xl shadow-inner border border-gray-100">
                    <QRImage codigo={qrGenerado.codigo} size={180} />
                </div>
                <div className="flex gap-2 w-full">
                    <button onClick={onBack}
                        className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Ver lista</button>
                    <button
                        onClick={() => {
                            const canvas = document.querySelector('canvas') as HTMLCanvasElement
                            if (canvas) { const a = document.createElement('a'); a.download = `qr-visitante-${nombre}.png`; a.href = canvas.toDataURL(); a.click() }
                        }}
                        className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800"
                    >Descargar QR</button>
                </div>
            </div>
        )
    }

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden max-w-lg">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-50">
                <button onClick={onBack} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                    <ChevronRight size={16} className="rotate-180" />
                </button>
                <div>
                    <h2 className="font-semibold text-gray-900 text-sm">Nuevo QR — Visitante</h2>
                    <p className="text-xs text-gray-400">Mismos datos que el registro manual de entrada</p>
                </div>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                        Apartamento que visita <span className="text-red-400">*</span>
                    </label>
                    {aptoSelec ? (
                        <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                                <Building2 size={15} className="text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-semibold text-emerald-800 text-sm">{aptoSelec.titular_nombre}</p>
                                <p className="text-xs text-emerald-600">Torre {aptoSelec.torre} · Apto {aptoSelec.numero}</p>
                            </div>
                            <button type="button" onClick={() => { setAptoSelec(null); setVisitaA(''); setBusquedaApto('') }}
                                className="p-1.5 text-emerald-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-100 transition-colors">
                                <X size={14} />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                                <input
                                    value={busquedaApto}
                                    onChange={e => setBusquedaApto(e.target.value)}
                                    placeholder="Buscar por nombre o número..."
                                    className="w-full pl-9 pr-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900"
                                />
                            </div>
                            {busquedaApto.trim() && (
                                <div className="max-h-40 overflow-y-auto border border-gray-100 rounded-xl divide-y divide-gray-50">
                                    {cargandoAptos ? (
                                        <div className="py-4 flex justify-center"><div className="w-4 h-4 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin" /></div>
                                    ) : aptosFiltrados.slice(0, 10).map(a => (
                                        <button key={`${a.torre}-${a.numero}`} type="button" onClick={() => seleccionarApto(a)}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-left transition-colors">
                                            <Building2 size={13} className="text-gray-400 shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold text-gray-900 truncate">{a.titular_nombre || '—'}</p>
                                                <p className="text-xs text-gray-400">Torre {a.torre} · Apto {a.numero}</p>
                                            </div>
                                        </button>
                                    ))}
                                    {aptosFiltrados.length === 0 && <div className="py-4 text-center text-xs text-gray-400">Sin resultados</div>}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                        Nombre del visitante <span className="text-red-400">*</span>
                    </label>
                    <input value={nombre} onChange={e => setNombre(e.target.value)} required placeholder="Nombre completo"
                        className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                            Placa <span className="text-gray-300 font-normal normal-case tracking-normal">(opc.)</span>
                        </label>
                        <input value={placa} onChange={e => setPlaca(e.target.value.toUpperCase())} placeholder="ABC-123"
                            className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 uppercase" />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                            Celular <span className="text-gray-300 font-normal normal-case tracking-normal">(opc.)</span>
                        </label>
                        <input value={celular} onChange={e => setCelular(e.target.value)} placeholder="3XX XXX XXXX" type="tel"
                            className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900" />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                        Tipo de vehículo <span className="text-red-400">*</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                        {(['carro', 'moto', 'bicicleta'] as const).map(tipo => (
                            <button
                                key={tipo}
                                type="button"
                                onClick={() => setTipoVehiculo(tipo)}
                                className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border-2 font-semibold text-xs transition-all capitalize
                                    ${tipoVehiculo === tipo
                                        ? 'border-gray-900 bg-gray-900 text-white shadow-md'
                                        : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600'}`}
                            >
                                {tipo === 'carro' ? <Car size={18} /> : <Bike size={18} />}
                                <span>{tipo}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Fecha de vencimiento (opcional)</label>
                    <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                        className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900" />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Notas (opcional)</label>
                    <input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones…"
                        className="w-full px-3 py-3 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900" />
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 rounded-xl">
                        <XCircle size={14} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600">{error}</p>
                    </div>
                )}
                <button type="submit" disabled={loading}
                    className="w-full py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                    {loading ? <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Generando…</> : <><QrCode size={15} /> Generar QR</>}
                </button>
            </form>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL HISTORIAL — con tiempo real
// ════════════════════════════════════════════════════════════════
function PanelHistorial({ isAdmin }: { isAdmin: boolean }) {
    const [accesos, setAccesos] = useState<any[]>([])
    const [cargando, setCargando] = useState(true)
    const supabaseRef = useRef(createClient())

    const fetchAccesos = useCallback(async () => {
        try {
            const data = await getAccesosQR(100)
            setAccesos(data)
        } catch { }
        setCargando(false)
    }, [])

    useEffect(() => {
        fetchAccesos()
        const supabase = supabaseRef.current
        const ch = supabase.channel('historial_qr_rt')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'accesos_qr' }, fetchAccesos)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
    }, [fetchAccesos])

    if (cargando) return (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-700 rounded-full animate-spin" />
        </div>
    )

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3.5 border-b border-gray-50">
                <History size={14} className="text-gray-400" />
                <h2 className="font-semibold text-gray-900 text-sm">Historial de accesos QR</h2>
                <span className="ml-auto text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{accesos.length}</span>
                <button onClick={fetchAccesos} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50 transition-colors ml-1" title="Actualizar">
                    <RefreshCw size={13} />
                </button>
            </div>

            {accesos.length === 0 ? (
                <div className="p-10 flex flex-col items-center gap-3">
                    <History size={28} className="text-gray-200" />
                    <p className="text-sm text-gray-400">Sin accesos QR registrados todavía</p>
                </div>
            ) : (
                <div className="divide-y divide-gray-50">
                    {accesos.map(a => {
                        const esProp = a.codigos_qr?.tipo === 'propietario'
                        return (
                            <div key={a.id} className="flex items-center gap-3 px-5 py-3.5">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${a.tipo_acceso === 'entrada' ? 'bg-emerald-50' : 'bg-gray-100'}`}>
                                    {a.tipo_acceso === 'entrada'
                                        ? <LogIn size={14} className="text-emerald-600" />
                                        : <LogOut size={14} className="text-gray-500" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-900">
                                        {esProp
                                            ? `T${a.codigos_qr?.apartamento_torre}-${a.codigos_qr?.apartamento_numero}`
                                            : a.codigos_qr?.visitante_nombre || '—'}
                                    </p>
                                    <p className="text-[10px] text-gray-400">
                                        {a.tipo_acceso === 'entrada' ? 'Entrada' : 'Salida'} · {esProp ? 'Propietario' : 'Visitante'}
                                        {a.placa && a.placa !== 'QR-VISIT' && ` · ${a.placa}`}
                                    </p>
                                </div>
                                <p className="text-[10px] text-gray-400 shrink-0">{fmtCorto(a.fecha_acceso)}</p>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}