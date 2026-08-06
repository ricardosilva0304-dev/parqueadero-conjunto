'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import {
    QrCode, Camera, CheckCircle2, XCircle, AlertTriangle, Clock,
    Car, ShieldOff, RefreshCw, LogIn, LogOut,
    Building2, Phone, Plus, Trash2, ToggleLeft, ToggleRight,
    User, BadgeCheck, Scan, X, Lock, Bike, Search, AlertCircle, Download,
    ChevronLeft
} from 'lucide-react'
import {
    validarQR, registrarAccesoQR, getCodigosQR,
    generarQRPropietario, generarQRVisitante, toggleQR, eliminarQR,
    getVigilantesQR, getApartamentosConVehiculos
} from './actions'
import type { ResultadoScanQR } from './actions'
import QRCode from 'qrcode'
import { fmtCol } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────
function fmt(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function fmtCorto(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

// ── QR Image ─────────────────────────────────────────────────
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

// ── InfoChip ─────────────────────────────────────────────────
function InfoChip({ icon, label, color }: { icon: React.ReactNode; label: string; color?: 'red' | 'amber' | 'gray' | 'blue' | 'emerald' }) {
    const cls = {
        red: 'bg-red-50 dark:bg-red-500/10 text-red-700',
        amber: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700',
        gray: 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-400',
        blue: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700',
        emerald: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700',
    }
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${cls[color || 'gray']}`}>
            {icon} {label}
        </span>
    )
}

// ════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ════════════════════════════════════════════════════════════════
type Tab = 'escanear' | 'admin'

export default function AccesoQRPage() {
    const [perfil, setPerfil] = useState<any>(null)
    const [cargando, setCargando] = useState(true)
    const [tab, setTab] = useState<Tab>('escanear')
    const router = useRouter()
    const supabase = useRef(createClient()).current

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
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Acceso QR" />
                <main className="w-full p-3 sm:p-5 lg:p-8 space-y-4 fade-in">

                    {/* Header + Tabs */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                        <div className="flex-1">
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900 dark:text-gray-100 flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-gray-900 flex items-center justify-center shrink-0">
                                    <QrCode size={16} className="text-white" />
                                </div>
                                Acceso QR
                            </h1>
                        </div>
                        {/* Tabs: solo si es admin muestra ambas */}
                        {isAdmin && (
                            <div className="flex gap-1 bg-white dark:bg-neutral-900 border border-gray-100 dark:border-neutral-800 rounded-xl p-1 shadow-sm w-fit">
                                <button
                                    onClick={() => setTab('escanear')}
                                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                        ${tab === 'escanear' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:bg-neutral-800/60'}`}
                                >
                                    <Scan size={13} />Escanear
                                </button>
                                <button
                                    onClick={() => setTab('admin')}
                                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all
                                        ${tab === 'admin' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:bg-neutral-800/60'}`}
                                >
                                    <QrCode size={13} />Administrar QR
                                </button>
                            </div>
                        )}
                    </div>

                    {tab === 'escanear' && isVigilante && <PanelEscaneo perfil={perfil} />}
                    {tab === 'escanear' && !isVigilante && <AccesoDenegado />}
                    {tab === 'admin' && isAdmin && <PanelAdminQR />}
                    {tab === 'admin' && !isAdmin && <AccesoDenegado />}

                </main>
            </div>
        </div>
    )
}

function AccesoDenegado() {
    return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                <Lock size={20} className="text-red-400" />
            </div>
            <p className="font-semibold text-gray-700 dark:text-gray-300">Acceso denegado</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 text-center">No tienes permisos para esta sección.</p>
        </div>
    )
}

// ════════════════════════════════════════════════════════════════
// PANEL DE ESCANEO
// ════════════════════════════════════════════════════════════════
function PanelEscaneo({ perfil }: { perfil: any }) {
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
            {/* Error banner */}
            {errorAcceso && (
                <div className="flex items-center gap-3 px-4 py-3 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-800/40 rounded-2xl">
                    <AlertCircle size={15} className="text-red-400 shrink-0" />
                    <p className="text-sm text-red-600 flex-1">{errorAcceso}</p>
                    <button onClick={() => setErrorAcceso('')} className="text-red-300 hover:text-red-500 transition-colors"><X size={14} /></button>
                </div>
            )}

            {/* Layout de 2 columnas en desktop */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                {/* Resultado visible en móvil primero */}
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

                {/* Columna cámara */}
                <div className="space-y-3">
                    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 overflow-hidden shadow-sm">
                        {/* Cabecera */}
                        <div className="px-5 py-4 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Camera size={15} className="text-gray-400 dark:text-gray-500" />
                                <h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Escáner QR</h2>
                            </div>
                            {modo === 'camara' && (
                                <button onClick={() => { detenerCamara(); setModo('idle') }}
                                    className="p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 transition-colors rounded-lg hover:bg-gray-50 dark:bg-neutral-800/60">
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        <div className="p-5">
                            {/* Idle — pantalla inicial limpia */}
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
                                        <p className="font-bold text-gray-900 dark:text-gray-100 text-base">Listo para escanear</p>
                                        <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">Abre la cámara y apunta<br />al código QR del residente</p>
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

                            {/* Cámara activa */}
                            {modo === 'camara' && (
                                <div className="relative">
                                    <video
                                        ref={videoRef}
                                        className="w-full rounded-2xl bg-black aspect-video object-cover"
                                        muted playsInline
                                    />
                                    {/* Visor de escaneo */}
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

                            {/* Resultado — solo muestra botón de reinicio */}
                            {modo === 'resultado' && (
                                <div className="flex flex-col items-center gap-3 py-4">
                                    <div className="w-16 h-16 rounded-2xl bg-gray-50 dark:bg-neutral-800/60 flex items-center justify-center">
                                        <CheckCircle2 size={28} className="text-emerald-500" />
                                    </div>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">QR escaneado</p>
                                    <button
                                        onClick={resetear}
                                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700
                                            text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors"
                                    >
                                        <RefreshCw size={14} /> Escanear otro
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Chip de instrucción */}
                    {modo === 'idle' && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-800/40 rounded-2xl">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-500/15 flex items-center justify-center shrink-0">
                                <Scan size={13} className="text-blue-600" />
                            </div>
                            <p className="text-xs text-blue-700 leading-relaxed">
                                <span className="font-semibold">¿Cómo funciona?</span> El sistema detecta el QR automáticamente al apuntar la cámara. No necesitas tocar nada.
                            </p>
                        </div>
                    )}
                </div>

                {/* Columna resultado (desktop) */}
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

            {/* Modal cobro visitante */}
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
    // Cargando
    if (procesando && !resultado) {
        return (
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm p-10 flex flex-col items-center gap-4">
                <div className="w-12 h-12 rounded-full border-2 border-gray-200 dark:border-neutral-700 border-t-gray-700 animate-spin" />
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Validando código QR…</p>
            </div>
        )
    }

    // Error
    if (resultado && !resultado.ok) {
        const colores: Record<string, string> = {
            INVALIDO: 'bg-red-50 dark:bg-red-500/10 border-red-100 dark:border-red-800/40',
            INACTIVO: 'bg-gray-50 dark:bg-neutral-800/60 border-gray-200 dark:border-neutral-700',
            VENCIDO: 'bg-amber-50 dark:bg-amber-500/10 border-amber-100 dark:border-amber-800/40',
            ERROR: 'bg-red-50 dark:bg-red-500/10 border-red-100 dark:border-red-800/40',
        }
        const iconos: Record<string, React.ReactNode> = {
            INVALIDO: <XCircle size={28} className="text-red-500" />,
            INACTIVO: <ShieldOff size={28} className="text-gray-500 dark:text-gray-400" />,
            VENCIDO: <Clock size={28} className="text-amber-500" />,
            ERROR: <AlertTriangle size={28} className="text-red-400" />,
        }
        const codigo = resultado.codigo_error || 'ERROR'
        return (
            <div className={`rounded-2xl border p-6 flex flex-col items-center gap-4 ${colores[codigo] || colores.ERROR}`}>
                <div className="w-16 h-16 rounded-full bg-white dark:bg-neutral-900 flex items-center justify-center shadow-sm">
                    {iconos[codigo] || iconos.ERROR}
                </div>
                <div className="text-center">
                    <p className="font-bold text-gray-900 dark:text-gray-100 text-base">Acceso no permitido</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{resultado.error}</p>
                </div>
                <button onClick={onReset}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700
                        text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-white dark:bg-neutral-900 transition-colors">
                    <RefreshCw size={14} /> Escanear otro
                </button>
            </div>
        )
    }

    // Éxito — acción completada
    if (resultado?.ok && accionHecha) {
        const esEntrada = accionHecha === 'entrada'
        return (
            <div className={`rounded-2xl border p-8 flex flex-col items-center gap-4
                ${esEntrada ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-800/40' : 'bg-gray-50 dark:bg-neutral-800/60 border-gray-200 dark:border-neutral-700'}`}>
                <div className={`w-20 h-20 rounded-full flex items-center justify-center shadow-md
                    ${esEntrada ? 'bg-emerald-500' : 'bg-gray-800'}`}>
                    {esEntrada
                        ? <LogIn size={36} className="text-white" />
                        : <LogOut size={36} className="text-white" />}
                </div>
                <div className="text-center">
                    <p className={`font-black text-2xl ${esEntrada ? 'text-emerald-700' : 'text-gray-800 dark:text-gray-200'}`}>
                        {esEntrada ? '¡Entrada!' : '¡Salida!'}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium">
                        {resultado.tipo === 'propietario'
                            ? resultado.apartamento?.titular_nombre
                            : resultado.qr.visitante_nombre}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Acceso registrado exitosamente</p>
                </div>
                <button onClick={onReset}
                    className="mt-2 flex items-center gap-2 px-5 py-3 rounded-2xl bg-gray-900
                        text-white text-sm font-bold hover:bg-gray-800 transition-colors active:scale-[0.97]">
                    <Camera size={16} /> Escanear otro
                </button>
            </div>
        )
    }

    // Esperando — sin resultado aún
    if (!resultado) {
        return (
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
                <div className="w-16 h-16 rounded-2xl bg-gray-50 dark:bg-neutral-800/60 flex items-center justify-center">
                    <Scan size={28} className="text-gray-200 dark:text-gray-700" />
                </div>
                <p className="text-sm font-semibold text-gray-400 dark:text-gray-500">Esperando escaneo</p>
                <p className="text-xs text-gray-300 dark:text-gray-600">El resultado aparecerá aquí<br />después de escanear</p>
            </div>
        )
    }

    // Resultado OK — formulario de registro
    const esPropietario = resultado.tipo === 'propietario'
    const ultimoTipo = resultado.ultimoAcceso?.tipo_acceso

    return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-emerald-100 dark:border-emerald-800/40 shadow-sm overflow-hidden">
            {/* Cabecera de identidad */}
            <div className={`px-5 py-4 flex items-center gap-3
                ${esPropietario ? 'bg-blue-600' : 'bg-violet-600'}`}>
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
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
                {/* Info propietario */}
                {esPropietario && (
                    <>
                        <div className="flex flex-wrap gap-2">
                            <InfoChip icon={<Building2 size={11} />} label={`T${resultado.qr.apartamento_torre} · Apto ${resultado.qr.apartamento_numero}`} color="blue" />
                            {resultado.apartamento?.titular_telefono && (
                                <InfoChip icon={<Phone size={11} />} label={resultado.apartamento.titular_telefono} />
                            )}
                        </div>
                        {resultado.qr.visitante_nombre && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-800/40 rounded-xl">
                                <User size={12} className="text-amber-500 shrink-0" />
                                <p className="text-xs text-amber-700"><span className="font-semibold">Arrendatario:</span> {resultado.qr.visitante_nombre}</p>
                            </div>
                        )}
                        {resultado.vehiculos.length > 0 && (
                            <div>
                                <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                                    {resultado.vehiculos.length > 1 ? 'Selecciona el vehículo' : 'Vehículo'}
                                </p>
                                <div className="space-y-1.5">
                                    {resultado.vehiculos.map((v: any) => (
                                        <button key={v.placa} onClick={() => onPlacaChange(v.placa)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left
                                                ${placaSelec === v.placa
                                                    ? 'border-blue-400 bg-blue-50 dark:bg-blue-500/10'
                                                    : 'border-gray-100 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-800/60 hover:border-gray-200 dark:border-neutral-700'}`}>
                                            {v.tipo_vehiculo === 'moto'
                                                ? <Bike size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400 dark:text-gray-500'} />
                                                : <Car size={16} className={placaSelec === v.placa ? 'text-blue-600' : 'text-gray-400 dark:text-gray-500'} />}
                                            <div className="flex-1">
                                                <p className="font-bold text-sm text-gray-900 dark:text-gray-100">{v.placa}</p>
                                                <p className="text-[10px] text-gray-400 dark:text-gray-500 capitalize">{v.tipo_vehiculo} · {v.relacion}</p>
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

                {/* Info visitante */}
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

                {/* Último acceso */}
                {resultado.ultimoAcceso && (
                    <div className="flex items-center gap-2 text-[11px] text-gray-400 dark:text-gray-500 px-3 py-2 bg-gray-50 dark:bg-neutral-800/60 rounded-xl">
                        <Clock size={12} />
                        <span>Último acceso: <span className="font-semibold">{resultado.ultimoAcceso.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'}</span> · {fmtCorto(resultado.ultimoAcceso.fecha_acceso)}</span>
                    </div>
                )}

                {/* Selector vigilante */}
                <div>
                    <label className="block text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1.5">
                        Vigilante que registra <span className="text-red-400">*</span>
                    </label>
                    <select
                        value={vigilanteId}
                        onChange={e => onVigilanteChange(e.target.value)}
                        className={`w-full px-3 py-3 text-sm rounded-xl border-2 focus:outline-none bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 transition-colors font-medium
                            ${!vigilanteId ? 'border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-500/10' : 'border-gray-200 dark:border-neutral-700'}`}
                    >
                        <option value="">— Selecciona tu nombre —</option>
                        {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                    </select>
                    {!vigilanteId && (
                        <p className="text-[10px] text-red-500 mt-1">Selecciona tu nombre para poder registrar</p>
                    )}
                </div>

                {/* Botones de acción */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                    {/* SALIDA primero */}
                    <button
                        onClick={() => onRegistrar('salida')}
                        disabled={procesando || !vigilanteId || (esPropietario && resultado.vehiculos.length > 1 && !placaSelec)}
                        className="flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.97] bg-gray-900 text-white hover:bg-gray-800 shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <LogOut size={16} /> Salida
                    </button>
                    {/* ENTRADA segundo */}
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
            <div className="relative w-full sm:max-w-md bg-white dark:bg-neutral-900 sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 dark:border-neutral-800">
                    <div>
                        <h2 className="font-bold text-gray-900 dark:text-gray-100">Registrar salida</h2>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                            {snap.visitante_nombre} · <span className="font-bold text-gray-700 dark:text-gray-300">{snap.placa}</span>
                            {valor > 0 && <> · <span className="font-bold text-emerald-700">{fmtPesos(valor)}</span></>}
                            {valor === 0 && <> · <span className="text-emerald-600 font-semibold">Gratis</span></>}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                        <X size={18} />
                    </button>
                </div>
                <div className="px-5 py-5 space-y-3">
                    {(['pagado', 'pendiente'] as const).map(op => (
                        <button key={op} onClick={() => setOpcion(op)}
                            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                                ${opcion === op
                                    ? op === 'pagado' ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10' : 'border-amber-400 bg-amber-50 dark:bg-amber-500/10'
                                    : 'border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-gray-200 dark:border-neutral-700'}`}>
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
                                ${opcion === op ? op === 'pagado' ? 'bg-emerald-100 dark:bg-emerald-500/15' : 'bg-amber-100 dark:bg-amber-500/15' : 'bg-gray-100 dark:bg-neutral-800'}`}>
                                {op === 'pagado'
                                    ? <CheckCircle2 size={20} className={opcion === op ? 'text-emerald-600' : 'text-gray-400 dark:text-gray-500'} />
                                    : <AlertCircle size={20} className={opcion === op ? 'text-amber-600' : 'text-gray-400 dark:text-gray-500'} />}
                            </div>
                            <div>
                                <p className={`font-semibold text-sm ${opcion === op ? op === 'pagado' ? 'text-emerald-800' : 'text-amber-800' : 'text-gray-800 dark:text-gray-200'}`}>
                                    {op === 'pagado' ? 'Pagó de inmediato' : 'Quedó pendiente'}
                                </p>
                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                                    {op === 'pagado' ? 'Canceló el valor al salir' : 'El pago se realizará después'}
                                </p>
                            </div>
                            {opcion === op && <div className={`ml-auto w-4 h-4 rounded-full shrink-0 ${op === 'pagado' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
                        </button>
                    ))}
                    {opcion === 'pendiente' && (
                        <input value={motivo} onChange={e => setMotivo(e.target.value)}
                            placeholder="Motivo del pendiente (obligatorio)"
                            className="w-full px-3 py-2.5 text-sm rounded-xl border border-amber-200 dark:border-amber-800/40 focus:outline-none focus:border-amber-400 bg-amber-50 dark:bg-amber-500/10 text-gray-900 dark:text-gray-100 placeholder:text-amber-300" />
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
// PANEL ADMIN — Gestión de QRs
// ════════════════════════════════════════════════════════════════
type PanelAdmin = 'lista' | 'nuevo-propietario' | 'nuevo-visitante'

function PanelAdminQR() {
    const [panel, setPanel] = useState<PanelAdmin>('lista')
    const [qrs, setQrs] = useState<any[]>([])
    const [cargando, setCargando] = useState(true)
    const [qrSelec, setQrSelec] = useState<any | null>(null)
    const [toggling, setToggling] = useState<string | null>(null)
    const [eliminando, setEliminando] = useState<string | null>(null)
    const [confirmElim, setConfirmElim] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [filtroTipo, setFiltroTipo] = useState<'todos' | 'propietario' | 'visitante'>('todos')
    const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activo' | 'inactivo'>('todos')

    const cargar = useCallback(async () => {
        setCargando(true)
        try { setQrs(await getCodigosQR()) } catch { }
        setCargando(false)
    }, [])

    useEffect(() => { cargar() }, [cargar])

    const supabase = useRef(createClient()).current
    useEffect(() => {
        const ch = supabase.channel('admin_qr_rt2')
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

    if (panel === 'nuevo-propietario') return <FormNuevoQRPropietario onBack={() => { setPanel('lista'); cargar() }} />
    if (panel === 'nuevo-visitante') return <FormNuevoQRVisitante onBack={() => { setPanel('lista'); cargar() }} />

    // Filtrar QRs
    const qrsFiltrados = qrs.filter(q => {
        const vencido = q.fecha_vencimiento && new Date(q.fecha_vencimiento) < new Date()
        const matchTipo = filtroTipo === 'todos' || q.tipo === filtroTipo
        const matchEstado = filtroEstado === 'todos'
            || (filtroEstado === 'activo' && q.activo && !vencido)
            || (filtroEstado === 'inactivo' && (!q.activo || vencido))
        const matchBusq = !busqueda.trim() || (() => {
            const b = busqueda.toLowerCase()
            return (
                (q.tipo === 'propietario' && (`t${q.apartamento_torre}-${q.apartamento_numero}`).toLowerCase().includes(b)) ||
                (q.visitante_nombre?.toLowerCase().includes(b))
            )
        })()
        return matchTipo && matchEstado && matchBusq
    })

    const propietarios = qrsFiltrados.filter(q => q.tipo === 'propietario')
    const visitantes = qrsFiltrados.filter(q => q.tipo === 'visitante')

    return (
        <div className="space-y-4">
            {/* Acciones y métricas */}
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => setPanel('nuevo-propietario')}
                        className="flex items-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors shadow-sm">
                        <Plus size={15} /> QR Propietario
                    </button>
                    <button onClick={() => setPanel('nuevo-visitante')}
                        className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-gray-300 rounded-xl text-sm font-bold hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors shadow-sm">
                        <Plus size={15} /> QR Visitante
                    </button>
                    <button onClick={cargar}
                        className="flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 text-gray-500 dark:text-gray-400 rounded-xl text-sm hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                        <RefreshCw size={14} />
                    </button>
                </div>
                {/* Métricas inline */}
                <div className="flex items-center gap-3 text-sm">
                    <span className="text-gray-400 dark:text-gray-500">Total: <span className="font-black text-gray-900 dark:text-gray-100">{qrs.length}</span></span>
                    <span className="text-blue-500">Prop: <span className="font-black">{qrs.filter(q => q.tipo === 'propietario').length}</span></span>
                    <span className="text-violet-500">Vis: <span className="font-black">{qrs.filter(q => q.tipo === 'visitante').length}</span></span>
                    <span className="text-emerald-500">Activos: <span className="font-black">{qrs.filter(q => q.activo).length}</span></span>
                </div>
            </div>

            {/* Filtros */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                    <input
                        value={busqueda}
                        onChange={e => setBusqueda(e.target.value)}
                        placeholder="Buscar por torre, apto o nombre…"
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-gray-50 dark:bg-neutral-800/60 text-gray-900 dark:text-gray-100 transition-colors"
                    />
                </div>
                <div className="flex gap-1 bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-neutral-700 rounded-xl p-1">
                    {([['todos', 'Todos'], ['propietario', 'Prop.'], ['visitante', 'Vis.']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroTipo(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                ${filtroTipo === val ? 'bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 shadow-sm border border-gray-200 dark:border-neutral-700' : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:text-gray-400'}`}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-1 bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-neutral-700 rounded-xl p-1">
                    {([['todos', 'Todos'], ['activo', 'Activos'], ['inactivo', 'Inactivos']] as const).map(([val, label]) => (
                        <button key={val} onClick={() => setFiltroEstado(val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
                                ${filtroEstado === val ? 'bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 shadow-sm border border-gray-200 dark:border-neutral-700' : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:text-gray-400'}`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Grid de tarjetas */}
            {cargando ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 h-40 animate-pulse" />
                    ))}
                </div>
            ) : qrsFiltrados.length === 0 ? (
                <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-12 flex flex-col items-center gap-3">
                    <QrCode size={36} className="text-gray-200 dark:text-gray-700" />
                    <p className="text-sm font-semibold text-gray-400 dark:text-gray-500">
                        {qrs.length === 0 ? 'No hay QRs generados' : 'Sin resultados para los filtros'}
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    {propietarios.length > 0 && (
                        <div>
                            <div className="flex items-center gap-2 mb-3 px-1">
                                <div className="w-5 h-5 rounded-md bg-blue-100 dark:bg-blue-500/15 flex items-center justify-center">
                                    <Building2 size={11} className="text-blue-600" />
                                </div>
                                <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300">Propietarios</h3>
                                <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 rounded-full">{propietarios.length}</span>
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
                                <div className="w-5 h-5 rounded-md bg-violet-100 dark:bg-violet-500/15 flex items-center justify-center">
                                    <User size={11} className="text-violet-600" />
                                </div>
                                <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300">Visitantes</h3>
                                <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 rounded-full">{visitantes.length}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {visitantes.map(q => (
                                    <TarjetaQR key={q.id} qr={q} onToggle={handleToggle} toggling={toggling}
                                        onVer={setQrSelec} onEliminar={setConfirmElim} />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Modal Ver QR */}
            {qrSelec && <ModalVerQR qr={qrSelec} onClose={() => setQrSelec(null)} />}

            {/* Modal confirmar eliminación */}
            {confirmElim && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmElim(null)} />
                    <div className="relative bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                                <Trash2 size={18} className="text-red-500" />
                            </div>
                            <div>
                                <p className="font-bold text-gray-900 dark:text-gray-100">¿Eliminar QR?</p>
                                <p className="text-xs text-gray-400 dark:text-gray-500">Esta acción no se puede deshacer</p>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setConfirmElim(null)}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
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
function TarjetaQR({ qr, onToggle, toggling, onVer, onEliminar }: {
    qr: any
    onToggle: (id: string, activo: boolean) => void
    toggling: string | null
    onVer: (qr: any) => void
    onEliminar: (id: string) => void
}) {
    const vencido = qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()
    const esPropietario = qr.tipo === 'propietario'
    const activo = qr.activo && !vencido

    return (
        <div className={`
            rounded-2xl border overflow-hidden transition-all duration-150 hover:shadow-md hover:-translate-y-0.5
            ${!activo ? 'bg-gray-50 dark:bg-neutral-800/60 border-gray-200 dark:border-neutral-700 opacity-75' : esPropietario ? 'bg-white dark:bg-neutral-900 border-blue-100 dark:border-blue-800/40' : 'bg-white dark:bg-neutral-900 border-violet-100 dark:border-violet-800/40'}
        `}>
            {/* Franja top */}
            <div className={`h-1 w-full ${!activo ? 'bg-gray-200 dark:bg-neutral-700' : esPropietario ? 'bg-blue-500' : 'bg-violet-500'}`} />

            <div className="p-4 space-y-3">
                {/* Cabecera */}
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                            {esPropietario
                                ? <Building2 size={13} className="text-blue-500 shrink-0" />
                                : <User size={13} className="text-violet-500 shrink-0" />}
                            <p className="font-black text-gray-900 dark:text-gray-100 text-base leading-none">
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
                            <p className="text-xs text-gray-400 dark:text-gray-500 ml-4 truncate">{qr.visita_a}</p>
                        )}
                    </div>
                    {/* Badge estado */}
                    {vencido ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-700 shrink-0">
                            <Clock size={9} />Vencido
                        </span>
                    ) : activo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 shrink-0">
                            <BadgeCheck size={9} />Activo
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400 shrink-0">
                            <ShieldOff size={9} />Inactivo
                        </span>
                    )}
                </div>

                {/* Fecha */}
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                    Creado {fmtCorto(qr.created_at)}
                    {qr.fecha_vencimiento && ` · Vence ${fmtCorto(qr.fecha_vencimiento)}`}
                </p>

                {/* Acciones */}
                <div className="flex items-center gap-1.5 pt-1 border-t border-gray-100 dark:border-neutral-800">
                    {/* Ver QR */}
                    <button onClick={() => onVer(qr)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl
                            text-xs font-semibold text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-neutral-800/60 hover:bg-gray-100 dark:bg-neutral-800 transition-colors border border-gray-200 dark:border-neutral-700">
                        <QrCode size={13} /> Ver QR
                    </button>

                    {/* Toggle activo/inactivo */}
                    <button
                        onClick={() => onToggle(qr.id, qr.activo)}
                        disabled={toggling === qr.id || vencido}
                        title={qr.activo ? 'Desactivar' : 'Activar'}
                        className={`flex items-center justify-center w-9 h-9 rounded-xl border transition-colors disabled:opacity-40
                            ${qr.activo
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-800/40 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-500/15'
                                : 'bg-gray-100 dark:bg-neutral-800 border-gray-200 dark:border-neutral-700 text-gray-400 dark:text-gray-500 hover:bg-gray-200 dark:bg-neutral-700'}`}>
                        {qr.activo ? <ToggleRight size={17} /> : <ToggleLeft size={17} />}
                    </button>

                    {/* Eliminar */}
                    <button onClick={() => onEliminar(qr.id)}
                        title="Eliminar QR"
                        className="flex items-center justify-center w-9 h-9 rounded-xl border border-gray-200 dark:border-neutral-700
                            bg-white dark:bg-neutral-900 text-gray-400 dark:text-gray-500 hover:bg-red-50 dark:bg-red-500/10 hover:text-red-500 hover:border-red-200 dark:border-red-800/40 transition-colors">
                        <Trash2 size={14} />
                    </button>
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
            <div className="relative bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-xs shadow-2xl flex flex-col items-center gap-5">
                <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">
                    <X size={16} />
                </button>
                <div className="text-center">
                    <p className="font-black text-gray-900 dark:text-gray-100 text-lg">
                        {qr.tipo === 'propietario'
                            ? `Torre ${qr.apartamento_torre} · Apto ${qr.apartamento_numero}`
                            : qr.visitante_nombre}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 capitalize">QR de {qr.tipo}</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-2xl border border-gray-100 dark:border-neutral-800">
                    <QRImage codigo={qr.codigo} size={200} />
                </div>
                {vencido
                    ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-700"><Clock size={11} />Vencido</span>
                    : qr.activo
                        ? <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700"><BadgeCheck size={11} />Activo</span>
                        : <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400"><ShieldOff size={11} />Inactivo</span>}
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

// ════════════════════════════════════════════════════════════════
// FORMULARIO QR PROPIETARIO (sin cambios funcionales)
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
    const [aptoSelec, setAptoSelec] = useState<any | null>(null)
    const [cargandoDatos, setCargandoDatos] = useState(true)
    const [nombreArrendatario, setNombreArrendatario] = useState('')
    const [hayArrendatario, setHayArrendatario] = useState(false)

    useEffect(() => {
        getApartamentosConVehiculos()
            .then(({ apartamentos, vehiculos }) => { setApartamentos(apartamentos); setVehiculos(vehiculos) })
            .catch(() => { }).finally(() => setCargandoDatos(false))
    }, [])

    const aptosFiltrados = apartamentos.filter(a => {
        if (!busquedaApto.trim()) return true
        const q = busquedaApto.toLowerCase()
        return a.titular_nombre?.toLowerCase().includes(q) || `t${a.torre}-${a.numero}`.includes(q) || `${a.torre}${a.numero}`.includes(q)
    })
    const vehiculosDelApto = vehiculos.filter(v => aptoSelec && v.torre === aptoSelec.torre && v.numero === aptoSelec.numero)

    const seleccionarApto = (a: any) => {
        setAptoSelec(a); setTorre(a.torre); setNumero(a.numero); setBusquedaApto('')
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

    if (qrGenerado) return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm p-8 flex flex-col items-center gap-5 max-w-sm mx-auto">
            <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                <CheckCircle2 size={26} className="text-emerald-500" />
            </div>
            <div className="text-center">
                <p className="font-bold text-gray-900 dark:text-gray-100 text-base">¡QR generado!</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Torre {torre} · Apto {numero}</p>
                {aptoSelec?.titular_nombre && <p className="text-xs text-gray-400 dark:text-gray-500">{aptoSelec.titular_nombre}</p>}
                {nombreArrendatario && <p className="text-xs text-amber-600">Arrendatario: {nombreArrendatario}</p>}
            </div>
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-2xl border border-gray-100 dark:border-neutral-800"><QRImage codigo={qrGenerado.codigo} size={180} /></div>
            <div className="flex gap-2 w-full">
                <button onClick={onBack} className="flex-1 py-2.5 border border-gray-200 dark:border-neutral-700 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors">Ver lista</button>
                <button onClick={() => { const c = document.querySelector('canvas') as HTMLCanvasElement; if (c) { const a = document.createElement('a'); a.download = `qr-T${torre}-${numero}.png`; a.href = c.toDataURL(); a.click() } }}
                    className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                    <Download size={14} /> Descargar
                </button>
            </div>
        </div>
    )

    return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm overflow-hidden max-w-2xl">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-neutral-800">
                <button onClick={onBack} className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-100 dark:bg-neutral-800 transition-colors">
                    <ChevronLeft size={16} />
                </button>
                <div>
                    <h2 className="font-bold text-gray-900 dark:text-gray-100">Nuevo QR — Propietario</h2>
                    <p className="text-xs text-gray-400 dark:text-gray-500">Selecciona el apartamento y genera el código</p>
                </div>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-5">
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Apartamento *</label>
                    {aptoSelec ? (
                        <div className="flex items-center gap-3 p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/40 rounded-xl">
                            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                                <Building2 size={16} className="text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-emerald-800 text-sm">{aptoSelec.titular_nombre}</p>
                                <p className="text-xs text-emerald-600">Torre {aptoSelec.torre} · Apto {aptoSelec.numero} · {vehiculosDelApto.length} veh.</p>
                            </div>
                            <button type="button" onClick={() => { setAptoSelec(null); setTorre(''); setNumero('') }}
                                className="p-1.5 text-emerald-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-100 dark:bg-emerald-500/15 transition-colors">
                                <X size={14} />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 dark:text-gray-600" />
                                <input value={busquedaApto} onChange={e => setBusquedaApto(e.target.value)}
                                    placeholder="Buscar por nombre o número de apto..."
                                    className="w-full pl-9 pr-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100" />
                            </div>
                            {cargandoDatos ? (
                                <div className="py-4 flex justify-center"><div className="w-5 h-5 border-2 border-gray-200 dark:border-neutral-700 border-t-gray-500 rounded-full animate-spin" /></div>
                            ) : (
                                <div className="max-h-48 overflow-y-auto border border-gray-100 dark:border-neutral-800 rounded-xl divide-y divide-gray-50">
                                    {aptosFiltrados.slice(0, 20).map(a => (
                                        <button key={`${a.torre}-${a.numero}`} type="button" onClick={() => seleccionarApto(a)}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors text-left">
                                            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center shrink-0">
                                                <Building2 size={13} className="text-blue-500" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{a.titular_nombre || 'Sin propietario'}</p>
                                                <p className="text-xs text-gray-400 dark:text-gray-500">T{a.torre} · {a.numero}</p>
                                            </div>
                                            <span className="text-[10px] text-gray-300 dark:text-gray-600 shrink-0">{vehiculos.filter(v => v.torre === a.torre && v.numero === a.numero).length} veh.</span>
                                        </button>
                                    ))}
                                    {aptosFiltrados.length === 0 && <div className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">No se encontraron apartamentos</div>}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {hayArrendatario && (
                    <div>
                        <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                            Nombre del arrendatario <span className="text-amber-500">*</span>
                        </label>
                        <input value={nombreArrendatario} onChange={e => setNombreArrendatario(e.target.value)} placeholder="Ej: Juan Pérez"
                            className="w-full px-3 py-3 text-sm rounded-xl border border-amber-200 dark:border-amber-800/40 focus:outline-none focus:border-amber-400 bg-amber-50 dark:bg-amber-500/10 text-gray-900 dark:text-gray-100 placeholder:text-amber-300" />
                    </div>
                )}
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Fecha de vencimiento (opcional)</label>
                    <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                        className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Notas internas (opcional)</label>
                    <input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones…"
                        className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100" />
                </div>
                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-500/10 rounded-xl">
                        <XCircle size={14} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600">{error}</p>
                    </div>
                )}
                <button type="submit" disabled={loading || !aptoSelec}
                    className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generando…</> : <><QrCode size={15} />Generar QR</>}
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
        getApartamentosConVehiculos().then(({ apartamentos }) => setApartamentos(apartamentos)).catch(() => { }).finally(() => setCargandoAptos(false))
    }, [])

    const aptosFiltrados = apartamentos.filter(a => {
        if (!busquedaApto.trim()) return true
        const q = busquedaApto.toLowerCase()
        return a.titular_nombre?.toLowerCase().includes(q) || `t${a.torre}-${a.numero}`.includes(q) || `${a.torre}${a.numero}`.includes(q)
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!nombre.trim()) { setError('El nombre del visitante es obligatorio.'); return }
        setLoading(true); setError('')
        try {
            const data = await generarQRVisitante({ visitante_nombre: nombre, visitante_celular: celular || undefined, visita_a: visitaA || undefined, tipo_vehiculo: tipoVehiculo, placa: placa || undefined, fecha_vencimiento: vencimiento || undefined, notas: notas || undefined })
            setQrGenerado(data)
        } catch (err: any) { setError(err.message) }
        setLoading(false)
    }

    if (qrGenerado) return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm p-8 flex flex-col items-center gap-5 max-w-sm mx-auto">
            <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center"><CheckCircle2 size={26} className="text-emerald-500" /></div>
            <div className="text-center">
                <p className="font-bold text-gray-900 dark:text-gray-100">¡QR de visitante generado!</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{nombre}</p>
                {visitaA && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{visitaA}</p>}
            </div>
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-2xl border border-gray-100 dark:border-neutral-800"><QRImage codigo={qrGenerado.codigo} size={180} /></div>
            <div className="flex gap-2 w-full">
                <button onClick={onBack} className="flex-1 py-2.5 border border-gray-200 dark:border-neutral-700 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60">Ver lista</button>
                <button onClick={() => { const c = document.querySelector('canvas') as HTMLCanvasElement; if (c) { const a = document.createElement('a'); a.download = `qr-visitante-${nombre}.png`; a.href = c.toDataURL(); a.click() } }}
                    className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 flex items-center justify-center gap-2">
                    <Download size={14} />Descargar
                </button>
            </div>
        </div>
    )

    return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm overflow-hidden max-w-lg">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-neutral-800">
                <button onClick={onBack} className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-100 dark:bg-neutral-800 transition-colors"><ChevronLeft size={16} /></button>
                <div>
                    <h2 className="font-bold text-gray-900 dark:text-gray-100">Nuevo QR — Visitante</h2>
                    <p className="text-xs text-gray-400 dark:text-gray-500">Crea un QR temporal para un visitante</p>
                </div>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Apartamento que visita *</label>
                    {aptoSelec ? (
                        <div className="flex items-center gap-3 p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/40 rounded-xl">
                            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center shrink-0"><Building2 size={15} className="text-emerald-600" /></div>
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-emerald-800 text-sm">{aptoSelec.titular_nombre}</p>
                                <p className="text-xs text-emerald-600">T{aptoSelec.torre} · {aptoSelec.numero}</p>
                            </div>
                            <button type="button" onClick={() => { setAptoSelec(null); setVisitaA('') }} className="p-1.5 text-emerald-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-100 dark:bg-emerald-500/15">
                                <X size={14} />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 dark:text-gray-600" />
                                <input value={busquedaApto} onChange={e => setBusquedaApto(e.target.value)} placeholder="Buscar apartamento..."
                                    className="w-full pl-9 pr-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100" />
                            </div>
                            {busquedaApto.trim() && (
                                <div className="max-h-40 overflow-y-auto border border-gray-100 dark:border-neutral-800 rounded-xl divide-y divide-gray-50">
                                    {cargandoAptos ? (
                                        <div className="py-4 flex justify-center"><div className="w-4 h-4 border-2 border-gray-200 dark:border-neutral-700 border-t-gray-500 rounded-full animate-spin" /></div>
                                    ) : aptosFiltrados.slice(0, 10).map(a => (
                                        <button key={`${a.torre}-${a.numero}`} type="button"
                                            onClick={() => { setAptoSelec(a); setVisitaA(`T${a.torre} Apto ${a.numero} - ${a.titular_nombre}`); setBusquedaApto('') }}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:bg-neutral-800/60 text-left transition-colors">
                                            <Building2 size={13} className="text-gray-400 dark:text-gray-500 shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{a.titular_nombre || '—'}</p>
                                                <p className="text-xs text-gray-400 dark:text-gray-500">T{a.torre} · {a.numero}</p>
                                            </div>
                                        </button>
                                    ))}
                                    {aptosFiltrados.length === 0 && <div className="py-4 text-center text-xs text-gray-400 dark:text-gray-500">Sin resultados</div>}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Nombre del visitante *</label>
                    <input value={nombre} onChange={e => setNombre(e.target.value)} required placeholder="Nombre completo"
                        className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Placa (opc.)</label>
                        <input value={placa} onChange={e => setPlaca(e.target.value.toUpperCase())} placeholder="ABC-123"
                            className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100 uppercase" />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Celular (opc.)</label>
                        <input value={celular} onChange={e => setCelular(e.target.value)} placeholder="3XX XXX XXXX" type="tel"
                            className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 placeholder:text-gray-300 dark:text-gray-600 text-gray-900 dark:text-gray-100" />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Tipo de vehículo *</label>
                    <div className="grid grid-cols-3 gap-2">
                        {(['carro', 'moto', 'bicicleta'] as const).map(tipo => (
                            <button key={tipo} type="button" onClick={() => setTipoVehiculo(tipo)}
                                className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border-2 font-bold text-xs transition-all capitalize
                                    ${tipoVehiculo === tipo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-400 dark:text-gray-500 hover:border-gray-300 dark:border-neutral-600'}`}>
                                {tipo === 'carro' ? <Car size={18} /> : <Bike size={18} />}
                                {tipo}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">Fecha de vencimiento (opcional)</label>
                    <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)}
                        className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-gray-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100" />
                </div>
                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-500/10 rounded-xl">
                        <XCircle size={14} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600">{error}</p>
                    </div>
                )}
                <button type="submit" disabled={loading}
                    className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generando…</> : <><QrCode size={15} />Generar QR</>}
                </button>
            </form>
        </div>
    )
}