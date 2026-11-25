'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { usePrefs } from '@/lib/prefs'
import { vigilanteSugerido } from '@/lib/turnos'
import { reproducir } from '@/lib/sonidos'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  QrCode, Camera, X, RefreshCw, LogIn, LogOut, Search,
  Building2, Phone, AlertCircle, CheckCircle2, Keyboard, ArrowLeft, ShieldCheck
} from 'lucide-react'
import {
  validarQR, buscarApartamentoManual, registrarAccesoQR, getVigilantesQR, getApartamentosConVehiculos,
} from '@/app/acceso-qr/actions'
import type { ResultadoScanQR, ResultadoBusquedaManual } from '@/app/acceso-qr/actions'
import { VehiculoIcon } from '@/components/vehiculo-icon'
import { fmtCol } from '@/lib/utils'

type InfoResuelta = {
  origen: 'camara' | 'manual'
  codigoQrId: string | null
  torre: string
  numero: string
  titular: string
  telefono?: string | null
  arrendatario?: string | null
  vehiculos: { placa: string; tipo_vehiculo: string; descripcion?: string | null; relacion?: string | null }[]
  ultimoAcceso: { tipo_acceso: string; fecha_acceso: string } | null
}

// Indicador de pasos — refleja en qué punto del flujo está el usuario
// (Apartamento → Propietario → Confirmación), con la misma paleta que
// el resto de la app (gris oscuro = activo, esmeralda = completado).
function StepperPropietario({ paso }: { paso: 1 | 2 | 3 }) {
  const pasos = [
    { n: 1 as const, label: 'Apartamento' },
    { n: 2 as const, label: 'Propietario' },
    { n: 3 as const, label: 'Confirmación' },
  ]
  return (
    <div className="flex items-start px-5 pt-4 pb-1">
      {pasos.map((p, i) => (
        <div key={p.n} className={`flex items-center ${i < pasos.length - 1 ? 'flex-1' : ''}`}>
          <div className="flex flex-col items-center gap-1 shrink-0">
            <div className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold transition-colors
              ${paso === p.n ? 'bg-gradient-to-br from-brand to-brand-2 text-brand-ink' : paso > p.n ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>
              {paso > p.n ? <CheckCircle2 size={12} /> : p.n}
            </div>
            <span className={`text-[9px] font-semibold whitespace-nowrap ${paso >= p.n ? 'text-gray-600' : 'text-gray-300'}`}>{p.label}</span>
          </div>
          {i < pasos.length - 1 && (
            <div className={`h-0.5 flex-1 mx-1.5 mb-3.5 rounded-full ${paso > p.n ? 'bg-emerald-400' : 'bg-gray-100'}`} />
          )}
        </div>
      ))}
    </div>
  )
}

export default function RegistrarPropietarioModal({ onSuccess }: { onSuccess?: () => void }) {
  const [open, setOpen] = useState(false)
  const [modo, setModo] = useState<'inicio' | 'camara' | 'manual' | 'resultado'>('inicio')
  const [procesando, setProcesando] = useState(false)
  const [info, setInfo] = useState<InfoResuelta | null>(null)
  const [errorGeneral, setErrorGeneral] = useState('')
  const [placaSelec, setPlacaSelec] = useState('')
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [vigilanteId, setVigilanteId] = useState('')
  const prefs = usePrefs()
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const [accionHecha, setAccionHecha] = useState<'entrada' | 'salida' | null>(null)

  // Búsqueda manual
  const [apartamentos, setApartamentos] = useState<{ torre: string; numero: string; titular_nombre: string }[]>([])
  const [torreSel, setTorreSel] = useState('')
  const [numeroSel, setNumeroSel] = useState('')
  const [buscandoManual, setBuscandoManual] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanIntervalRef = useRef<NodeJS.Timeout | null>(null)

  const resetearTodo = useCallback(() => {
    setModo('inicio'); setInfo(null); setErrorGeneral(''); setPlacaSelec('')
    setAccionHecha(null); setTorreSel(''); setNumeroSel('')
  }, [])

  useEffect(() => {
    if (open) {
      resetearTodo()
      getVigilantesQR().then(v => { setVigilantes(v); setVigilanteId(vigilanteSugerido(v as any, prefsRef.current.vigilanteDefecto)) }).catch(() => { })
      getApartamentosConVehiculos().then(({ apartamentos, vehiculos }) => {
        // Solo torres/apartamentos que tienen al menos un vehículo activo registrado
        const conVehiculo = new Set(vehiculos.map((v: any) => `${v.torre}-${v.numero}`))
        setApartamentos(apartamentos.filter((a: any) => conVehiculo.has(`${a.torre}-${a.numero}`)))
      }).catch(() => { })
    }
  }, [open, resetearTodo])

  const detenerCamara = useCallback(() => {
    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
    scanIntervalRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }, [])

  useEffect(() => () => detenerCamara(), [detenerCamara])

  const procesarResultadoQR = (res: ResultadoScanQR) => {
    if (!res.ok) { setErrorGeneral(res.error); setModo('inicio'); return }
    if (res.tipo !== 'propietario') {
      setErrorGeneral('Este código QR es de un visitante, no de un propietario. Usa "Registrar Visitante".')
      setModo('inicio')
      return
    }
    setInfo({
      origen: 'camara',
      codigoQrId: res.qr.id,
      torre: res.qr.apartamento_torre,
      numero: res.qr.apartamento_numero,
      titular: res.apartamento?.titular_nombre || '—',
      telefono: res.apartamento?.titular_telefono,
      arrendatario: res.qr.visitante_nombre || null,
      vehiculos: res.vehiculos || [],
      ultimoAcceso: res.ultimoAcceso,
    })
    setPlacaSelec(res.vehiculos?.[0]?.placa || '')
    setModo('resultado')
  }

  const abrirCamara = useCallback(async () => {
    setErrorGeneral('')
    setModo('camara')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      })
      streamRef.current = stream
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play() }
      // @ts-ignore — API nativa del navegador, no todos la soportan (ver aviso en UI)
      if ('BarcodeDetector' in window) {
        // @ts-ignore
        const detector = new BarcodeDetector({ formats: ['qr_code'] })
        scanIntervalRef.current = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return
          try {
            const barcodes = await detector.detect(videoRef.current)
            if (barcodes.length > 0) {
              detenerCamara()
              setProcesando(true)
              const res = await validarQR(barcodes[0].rawValue)
              setProcesando(false)
              reproducir(res.ok ? 'ok' : 'error')
              procesarResultadoQR(res)
            }
          } catch { }
        }, 300)
      } else {
        detenerCamara()
        setErrorGeneral('Este navegador no puede leer códigos QR automáticamente. Usa la búsqueda manual.')
        setModo('inicio')
      }
    } catch {
      setModo('inicio')
      setErrorGeneral('No se pudo acceder a la cámara. Verifica los permisos del navegador o usa la búsqueda manual.')
    }
  }, [detenerCamara])

  const cerrarCamara = () => { detenerCamara(); setModo('inicio') }

  const irAManual = () => { detenerCamara(); setErrorGeneral(''); setModo('manual') }

  const numerosDisponibles = apartamentos.filter(a => a.torre === torreSel).sort((a, b) => a.numero.localeCompare(b.numero))
  const torresDisponibles = [...new Set(apartamentos.map(a => a.torre))].sort()

  const buscarManual = async () => {
    if (!torreSel || !numeroSel) return
    setBuscandoManual(true); setErrorGeneral('')
    const res: ResultadoBusquedaManual = await buscarApartamentoManual(torreSel, numeroSel)
    setBuscandoManual(false)
    if (!res.ok) { setErrorGeneral(res.error); return }
    setInfo({
      origen: 'manual',
      codigoQrId: res.codigoQrId,
      torre: res.apartamento.torre,
      numero: res.apartamento.numero,
      titular: res.apartamento.titular_nombre || '—',
      telefono: res.apartamento.titular_telefono,
      vehiculos: res.vehiculos,
      ultimoAcceso: res.ultimoAcceso,
    })
    setPlacaSelec(res.vehiculos?.[0]?.placa || '')
    setModo('resultado')
  }

  const registrar = async (tipoAcceso: 'entrada' | 'salida') => {
    if (!info) return
    if (!vigilanteId) { setErrorGeneral('Selecciona un vigilante antes de registrar el acceso.'); return }
    setProcesando(true); setErrorGeneral('')
    const vehiculoSel = info.vehiculos.find(v => v.placa === placaSelec)
    try {
      await registrarAccesoQR({
        codigo_qr_id: info.codigoQrId,
        tipo_acceso: tipoAcceso,
        placa: placaSelec || undefined,
        tipo_vehiculo: vehiculoSel?.tipo_vehiculo,
        vigilante_id: vigilanteId,
        apartamento_torre: info.torre,
        apartamento_numero: info.numero,
        metodo: info.origen,
        info_snapshot: {
          tipo: 'propietario',
          torre: info.torre,
          numero: info.numero,
          titular: info.titular,
          arrendatario: info.arrendatario || null,
          placa: placaSelec || null,
          tipo_vehiculo: vehiculoSel?.tipo_vehiculo || null,
        },
      })
      setAccionHecha(tipoAcceso)
      reproducir('ok')
      onSuccess?.()
    } catch (err: any) {
      reproducir('error')
      setErrorGeneral(err.message || 'No se pudo registrar el acceso.')
    }
    setProcesando(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) detenerCamara() }}>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-surface border-2 border-brand/70 text-ink text-sm font-black hover:bg-tint-amber hover:border-brand transition-colors active:scale-[0.97]"
      >
        <QrCode size={16} className="text-ember shrink-0" /> Propietario
      </button>

      <DialogContent closeTone="light" className="rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-md max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-white/10 bg-header">
          <div className="flex items-center justify-between pr-10">
            <div>
              <DialogTitle className="text-base font-black text-white">Registrar Propietario</DialogTitle>
              <p className="text-xs text-white/50 mt-0.5">Escanea el QR o busca el apartamento</p>
            </div>
            {modo !== 'inicio' && (
              <button onClick={resetearTodo} className="p-2 text-white/50 hover:text-white transition-colors rounded-lg hover:bg-white/10">
                <ArrowLeft size={16} />
              </button>
            )}
          </div>
        </DialogHeader>

        {modo !== 'inicio' && (
          <StepperPropietario paso={accionHecha ? 3 : modo === 'resultado' ? 2 : 1} />
        )}

        <div className="p-5 space-y-4">
          {errorGeneral && (
            <div className="flex items-start gap-2.5 px-4 py-3 bg-red-50 border border-red-100 rounded-2xl">
              <AlertCircle size={15} className="text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-600 dark:text-red-400 flex-1">{errorGeneral}</p>
              <button onClick={() => setErrorGeneral('')} className="text-red-300 hover:text-red-500"><X size={14} /></button>
            </div>
          )}

          {/* ── Inicio: elegir cámara o manual ───────────────── */}
          {modo === 'inicio' && (
            <div className="flex flex-col items-center gap-4 py-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                <CheckCircle2 size={11} /> Rápido y seguro
              </span>

              <div className="w-full rounded-2xl bg-gray-50 border border-gray-100 py-8 flex flex-col items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-header to-[#0d0a16] flex items-center justify-center shadow-lg">
                  <QrCode size={38} className="text-white" />
                </div>
                <div className="text-center px-6">
                  <p className="font-black text-gray-900 text-sm">Escanea el código QR del apartamento</p>
                  <p className="text-xs text-gray-400 mt-1">Con un solo escaneo podrás registrar el acceso del propietario de forma fácil y segura.</p>
                </div>
              </div>

              <button
                onClick={abrirCamara}
                className="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-brand to-brand-2 text-brand-ink rounded-2xl text-sm font-black shadow-[0_10px_20px_-10px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 transition-all active:scale-[0.97]"
              >
                <Camera size={18} /> Escanear código QR
              </button>

              <div className="flex items-center gap-3 w-full">
                <span className="h-px flex-1 bg-gray-100" />
                <span className="text-[10px] text-gray-300 font-semibold uppercase">o</span>
                <span className="h-px flex-1 bg-gray-100" />
              </div>

              <button
                onClick={irAManual}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors"
              >
                <Keyboard size={13} /> ¿No puedes escanear? Buscar manualmente
              </button>
            </div>
          )}

          {/* ── Cámara activa ─────────────────────────────────── */}
          {modo === 'camara' && (
            <div className="space-y-3">
              <div className="relative">
                <video ref={videoRef} className="w-full rounded-2xl bg-black aspect-square object-cover" muted playsInline />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-48 h-48 relative">
                    <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                    <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                    <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                    <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                  </div>
                </div>
                <button onClick={cerrarCamara} className="absolute top-2 right-2 p-2 bg-black/50 rounded-xl text-white">
                  <X size={16} />
                </button>
              </div>
              {procesando && <p className="text-center text-xs text-gray-400">Validando código…</p>}
              <button onClick={irAManual} className="w-full flex items-center justify-center gap-2 text-xs font-semibold text-gray-400 hover:text-gray-700 transition-colors py-1">
                <Keyboard size={13} /> Buscar manualmente en su lugar
              </button>
            </div>
          )}

          {/* ── Búsqueda manual ────────────────────────────────── */}
          {modo === 'manual' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gray-50 border border-gray-100 p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-surface border border-gray-200 flex items-center justify-center shrink-0">
                  <Building2 size={16} className="text-gray-400" />
                </div>
                <div>
                  <p className="text-xs font-black text-gray-700">Selecciona el apartamento</p>
                  <p className="text-[11px] text-gray-400">Completa los datos para continuar con el registro.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">Torre</label>
                  <select value={torreSel} onChange={e => { setTorreSel(e.target.value); setNumeroSel('') }}
                    className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 bg-surface text-gray-900 focus:outline-none focus:border-gray-400">
                    <option value="">Elegir…</option>
                    {torresDisponibles.map(t => <option key={t} value={t}>Torre {t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">Apartamento</label>
                  <select value={numeroSel} onChange={e => setNumeroSel(e.target.value)} disabled={!torreSel}
                    className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 bg-surface text-gray-900 focus:outline-none focus:border-gray-400 disabled:bg-gray-50 disabled:text-gray-300">
                    <option value="">Elegir…</option>
                    {numerosDisponibles.map(a => <option key={a.numero} value={a.numero}>{a.numero}</option>)}
                  </select>
                </div>
              </div>
              <button
                onClick={buscarManual}
                disabled={!torreSel || !numeroSel || buscandoManual}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-brand to-brand-2 text-brand-ink rounded-xl text-sm font-black hover:brightness-105 transition-all disabled:opacity-40"
              >
                <Search size={15} /> {buscandoManual ? 'Buscando…' : 'Buscar apartamento'}
              </button>

              <p className="flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
                <CheckCircle2 size={13} className="shrink-0" />
                Una vez selecciones el apartamento, podrás continuar con el registro.
              </p>
            </div>
          )}

          {/* ── Resultado: info + botones Entrada/Salida ──────── */}
          {modo === 'resultado' && info && !accionHecha && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-gray-100 p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-header flex items-center justify-center shrink-0">
                    <Building2 size={17} className="text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-gray-900 leading-tight">Torre {info.torre} · Apto {info.numero}</p>
                    <p className="text-xs text-gray-400 truncate">{info.titular}{info.arrendatario ? ` · Arrienda: ${info.arrendatario}` : ''}</p>
                  </div>
                </div>

                {info.telefono && (
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Phone size={12} /> {info.telefono}
                  </div>
                )}

                {info.ultimoAcceso && (
                  <div className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg w-fit
                    ${info.ultimoAcceso.tipo_acceso === 'entrada' ? 'bg-emerald-50 text-emerald-700 dark:text-emerald-300' : 'bg-gray-100 text-gray-600'}`}>
                    {info.ultimoAcceso.tipo_acceso === 'entrada' ? <LogIn size={12} /> : <LogOut size={12} />}
                    Último: {info.ultimoAcceso.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'} · {fmtCol(info.ultimoAcceso.fecha_acceso, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}

                {info.vehiculos.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Vehículo</p>
                    <div className="flex flex-wrap gap-1.5">
                      {info.vehiculos.map(v => (
                        <button
                          key={v.placa}
                          onClick={() => setPlacaSelec(v.placa)}
                          className={`flex items-center gap-1.5 pl-1.5 pr-3 py-1.5 rounded-xl border text-xs font-bold transition-colors
                            ${placaSelec === v.placa ? 'border-header bg-header text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                        >
                          <VehiculoIcon tipo={v.tipo_vehiculo} size="xs" />
                          {v.placa}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-300 italic">Sin vehículos registrados a este apartamento.</p>
                )}
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">
                  <ShieldCheck size={13} className="text-gray-400" />
                  Vigilante <span className="text-red-400">*</span>
                </label>
                <select
                  value={vigilanteId}
                  onChange={e => setVigilanteId(e.target.value)}
                  className={`w-full px-3 py-3 text-sm rounded-xl border cursor-pointer font-semibold focus:outline-none focus:border-gray-400 transition-colors
                    ${!vigilanteId ? 'border-red-200 bg-red-50/60 text-gray-400' : 'border-emerald-300 bg-surface text-gray-900'}`}
                >
                  <option value="">— Selecciona un vigilante —</option>
                  {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                </select>
                {!vigilanteId && (
                  <p className="mt-1 text-[11px] text-red-500 font-medium">Obligatorio</p>
                )}
                {vigilanteId && (
                  <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ {vigilantes.find(v => v.id === vigilanteId)?.nombre}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => registrar('entrada')}
                  disabled={procesando || !vigilanteId}
                  title={!vigilanteId ? 'Selecciona un vigilante primero' : undefined}
                  className="flex flex-col items-center gap-1.5 py-4 rounded-2xl bg-emerald-500 text-white font-black hover:bg-emerald-600 transition-colors disabled:opacity-40 disabled:hover:bg-emerald-500 disabled:cursor-not-allowed active:scale-[0.97]"
                >
                  <LogIn size={22} /> Entró
                </button>
                <button
                  onClick={() => registrar('salida')}
                  disabled={procesando || !vigilanteId}
                  title={!vigilanteId ? 'Selecciona un vigilante primero' : undefined}
                  className="flex flex-col items-center gap-1.5 py-4 rounded-2xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink font-black hover:brightness-105 transition-all disabled:opacity-40 disabled:hover:brightness-100 disabled:cursor-not-allowed active:scale-[0.97]"
                >
                  <LogOut size={22} /> Salió
                </button>
              </div>
            </div>
          )}

          {/* ── Éxito ──────────────────────────────────────────── */}
          {accionHecha && info && (
            <div className="flex flex-col items-center gap-4 py-6">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 size={30} className="text-emerald-500" />
              </div>
              <div className="text-center">
                <p className="font-bold text-gray-900">
                  {accionHecha === 'entrada' ? 'Entrada registrada' : 'Salida registrada'}
                </p>
                <p className="text-sm text-gray-400 mt-0.5">Torre {info.torre} · Apto {info.numero}</p>
              </div>
              <button onClick={resetearTodo}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                <RefreshCw size={14} /> Registrar otro
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}