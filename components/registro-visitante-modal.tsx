'use client'
import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getNextReceiptNumber, registrarVisitante, getVigilantes } from '@/app/visitantes/actions'
import { createClient } from '@/lib/supabase/client'
import { useConfig } from '@/lib/config-store'
import { usePrefs, recordarApto } from '@/lib/prefs'
import { vigilanteSugerido, type VigilanteTurno } from '@/lib/turnos'
import { reproducir } from '@/lib/sonidos'
import {
  Plus, Search, User, X, Car, Bike, AlertCircle, CheckCircle2, Zap, PartyPopper,
  Building2, ShieldCheck, UserPlus
} from 'lucide-react'

const inputClass = `w-full px-4 h-12 text-sm rounded-xl border border-line font-medium
  focus:outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-2/15 bg-surface placeholder:text-gray-300 text-ink transition-colors`
const labelClass = "flex items-center gap-2 text-[11px] font-extrabold text-ink-2 uppercase tracking-widest mb-2"

/** Ícono cuadrado con fondo suave que acompaña cada título de campo. */
function LabelIcon({ icon: Icon }: { icon: any }) {
  return (
    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-surface-3 text-ink shrink-0">
      <Icon size={13} />
    </span>
  )
}

function parsearApto(texto: string): { torre: string; numero: string } | null {
  const limpio = texto.trim().replace(/\s/g, '')
  const conGuion = limpio.match(/^(\d+)-(\d+)$/)
  if (conGuion) return { torre: conGuion[1], numero: conGuion[2] }
  const directo = limpio.match(/^(\d)(\d{2,3})$/)
  if (directo) return { torre: directo[1], numero: directo[2] }
  return null
}

// Validación de placas:
// ABC123 o ABC-123 (carro)
// ABC12A o ABC-12A (moto)
// ELECTRICA (moto eléctrica sin placa)
function validarPlaca(placa: string): { valida: boolean; tipo: 'carro' | 'moto' | 'electrica' | null; mensaje: string } {
  const p = placa.trim().toUpperCase().replace(/-/g, '')

  if (p === '') return { valida: false, tipo: null, mensaje: 'La placa es obligatoria' }
  if (p === 'ELECTRICA') return { valida: true, tipo: 'electrica', mensaje: '' }
  if (/^[A-Z]{3}\d{3}$/.test(p)) return { valida: true, tipo: 'carro', mensaje: '' }
  if (/^[A-Z]{3}\d{2}[A-Z]$/.test(p)) return { valida: true, tipo: 'moto', mensaje: '' }
  if (p.length < 6) return { valida: false, tipo: null, mensaje: 'Placa muy corta' }
  return { valida: false, tipo: null, mensaje: 'Formato: ABC-123 · ABC-12A · ELECTRICA' }
}

export default function RegistroVisitanteModal({ onSuccess }: { onSuccess?: () => void }) {
  const [open, setOpen] = useState(false)
  const [recibo, setRecibo] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [propietario, setPropietario] = useState<{ nombre: string; torre: string; numero: string } | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [errorBusqueda, setErrorBusqueda] = useState('')
  const [errorSubmit, setErrorSubmit] = useState('')
  const [placa, setPlaca] = useState('')
  const [errorPlaca, setErrorPlaca] = useState('')
  const [placaValida, setPlacaValida] = useState(false)
  const [vigilantes, setVigilantes] = useState<VigilanteTurno[]>([])
  const [vigilanteId, setVigilanteId] = useState('')
  const [tipoVehiculo, setTipoVehiculo] = useState<'carro' | 'moto'>('carro')
  const [salonComunal, setSalonComunal] = useState(false)
  const busquedaRef = useRef<HTMLInputElement>(null)
  const supabase = useRef(createClient()).current
  const cfg = useConfig()
  const prefs = usePrefs()
  const [ocupados, setOcupados] = useState<{ carro: number; moto: number }>({ carro: 0, moto: 0 })

  useEffect(() => {
    if (open) {
      getNextReceiptNumber().then(setRecibo)
      // Los tres vigilantes comparten usuario: se sugiere el que está de turno (o el fijado en este equipo)
      getVigilantes().then(v => { setVigilantes(v); setVigilanteId(vigilanteSugerido(v, prefs.vigilanteDefecto)) })
      // Cupos: cuántos vehículos hay adentro ahora
      supabase.from('registros').select('tipo_vehiculo').eq('estado_registro', 'activo').then(({ data }) => {
        const d = data ?? []
        setOcupados({
          carro: d.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length,
          moto: d.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length,
        })
      })
      setBusqueda(''); setPropietario(null); setErrorBusqueda('')
      setErrorSubmit(''); setPlaca(''); setErrorPlaca(''); setPlacaValida(false)
      setVigilanteId(''); setTipoVehiculo(prefs.tipoDefecto); setSalonComunal(false)
      setTimeout(() => busquedaRef.current?.focus(), 100)
    }
  }, [open])

  const handlePlacaChange = (val: string) => {
    const upper = val.toUpperCase().replace(/[^A-Z0-9-]/g, '')
    setPlaca(upper)
    if (!upper.trim()) { setErrorPlaca(''); setPlacaValida(false); return }
    const { valida, mensaje } = validarPlaca(upper)
    setErrorPlaca(valida ? '' : mensaje)
    setPlacaValida(valida)
  }

  const buscarPropietario = async (valorDirecto?: string) => {
    const texto = valorDirecto ?? busqueda
    if (!texto.trim()) return
    setBuscando(true); setErrorBusqueda(''); setPropietario(null)
    const parsed = parsearApto(texto)
    if (!parsed) { setErrorBusqueda('Formato inválido. Usa 5101 o 5-101'); setBuscando(false); return }
    const { data } = await supabase
      .from('apartamentos').select('titular_nombre, torre, numero')
      .eq('torre', parsed.torre).eq('numero', parsed.numero).maybeSingle()
    if (!data?.titular_nombre) {
      setErrorBusqueda(``)
    } else {
      setPropietario({ nombre: data.titular_nombre, torre: data.torre, numero: data.numero })
    }
    setBuscando(false)
  }

  const limpiarPropietario = () => {
    setPropietario(null); setBusqueda(''); setErrorBusqueda('')
    setTimeout(() => busquedaRef.current?.focus(), 50)
  }

  const toggleSalonComunal = () => {
    const next = !salonComunal
    setSalonComunal(next)
    if (next) {
      // Un evento en el salón comunal no tiene apartamento asociado
      setPropietario(null); setBusqueda(''); setErrorBusqueda('')
    } else {
      setTimeout(() => busquedaRef.current?.focus(), 50)
    }
  }

  // Derivar tipo de vehículo de la placa cuando sea posible
  const placaInfo = placa.trim() ? validarPlaca(placa) : null
  const tipoEfectivo = placaInfo?.tipo === 'carro' ? 'carro'
    : placaInfo?.tipo === 'moto' || placaInfo?.tipo === 'electrica' ? 'moto'
      : tipoVehiculo

  // Capacidad (Configuración → Capacidad)
  const cupo = tipoEfectivo === 'moto' ? cfg.capacidad.cupos_motos : cfg.capacidad.cupos_carros
  const adentro = tipoEfectivo === 'moto' ? ocupados.moto : ocupados.carro
  const sinCupo = cupo !== null && adentro >= cupo
  const bloqueadoPorCupo = sinCupo && cfg.capacidad.bloquear
  const nombreTipo = tipoEfectivo === 'moto' ? 'motos' : 'carros'

  const puedeGuardar = (!!propietario || salonComunal) && placaValida && !!vigilanteId && !bloqueadoPorCupo

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!propietario && !salonComunal) { setErrorBusqueda('Busca el apartamento o marca "Visita al salón comunal"'); return }
    const { valida, mensaje } = validarPlaca(placa)
    if (!valida) { setErrorPlaca(mensaje); return }
    if (!vigilanteId) return
    setLoading(true); setErrorSubmit('')
    try {
      const formData = new FormData(e.currentTarget)
      const data = Object.fromEntries(formData)
      await registrarVisitante({
        ...data,
        placa: placa.trim(),
        tipo_vehiculo: tipoEfectivo,
        numero_recibo: recibo,
        vigilante_entrada_id: vigilanteId,
      })
      if (propietario) recordarApto(`${propietario.torre}-${propietario.numero}`)
      reproducir('ok')
      setOpen(false)
      onSuccess?.()
    } catch (err: any) {
      reproducir('error')
      setErrorSubmit(err?.message || 'Error al registrar. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black shadow-[0_10px_20px_-10px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105 transition-all active:scale-[0.97]">
          <Plus size={16} className="shrink-0" /> Visitante
        </button>
      </DialogTrigger>

      <DialogContent closeTone="light" className="rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-surface-3">
        <DialogHeader className="px-5 py-4 bg-header">
          <div className="flex items-center justify-between gap-3 pr-10">
            <div className="flex items-center gap-3 min-w-0">
              <UserPlus size={26} className="text-white shrink-0" />
              <div className="min-w-0">
                <DialogTitle className="text-lg font-extrabold text-white leading-tight">Registrar Visitante</DialogTitle>
                <p className="text-xs text-faint mt-0.5">Rellena todos los campos obligatorios</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 rounded-xl px-3 py-2 shrink-0">
              <span className="text-xs text-white/60 font-medium">Recibo #</span>
              <input
                type="number" value={recibo}
                onChange={e => setRecibo(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-14 bg-transparent text-sm font-extrabold text-white text-right
                           focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-5 pt-5 pb-5 space-y-5 bg-surface">

          {/* ── Toggle: visita al salón comunal (sin residente) ── */}
          <button
            type="button"
            onClick={toggleSalonComunal}
            className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border transition-all text-left
              ${salonComunal
                ? 'border-brand-2 bg-tint-amber'
                : 'border-line-soft bg-surface-3 hover:border-line'}`}
          >
            <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors
              ${salonComunal ? 'bg-brand-2 border-brand-2' : 'border-line bg-surface'}`}>
              {salonComunal && <CheckCircle2 size={14} className="text-white" strokeWidth={3} />}
            </div>
            <PartyPopper size={20} className={salonComunal ? 'text-brand-2' : 'text-[#f59e0b]'} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-ink">Visita al salón comunal</p>
              <p className="text-xs text-muted-ink">Evento o alquiler sin residente asociado</p>
            </div>
          </button>

          {/* ── Fila 1: Apartamento + Placa ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Apartamento / Salón comunal */}
            <div>
              <label className={labelClass}>
                <LabelIcon icon={Building2} />
                {salonComunal ? 'Visita a' : <>Apartamento <span className="text-red-500">*</span></>}
              </label>
              {salonComunal ? (
                <>
                  <div className="flex items-center gap-2.5 px-4 rounded-xl bg-tint-amber border border-tint-amber-line h-12">
                    <PartyPopper size={16} className="text-brand-2 shrink-0" />
                    <span className="text-sm font-extrabold text-ink truncate">Salón comunal</span>
                  </div>
                  <input type="hidden" name="visita_a" value="Salón comunal" />
                </>
              ) : (
                <div className="flex gap-2">
                  <input
                    ref={busquedaRef} value={busqueda}
                    onChange={e => {
                      const val = e.target.value
                      setBusqueda(val); setErrorBusqueda(''); setPropietario(null)
                      if (parsearApto(val)) buscarPropietario(val)
                    }}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), buscarPropietario())}
                    placeholder="5101 ó 5-101"
                    className={`${inputClass} min-w-0 ${propietario ? 'opacity-50' : ''}`}
                    disabled={!!propietario}
                  />
                  {propietario ? (
                    <button type="button" onClick={limpiarPropietario}
                      className="w-12 h-12 flex items-center justify-center rounded-xl border border-line text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors shrink-0">
                      <X size={16} />
                    </button>
                  ) : (
                    <button type="button" onClick={() => buscarPropietario()}
                      disabled={buscando || !busqueda.trim()}
                      className="w-12 h-12 flex items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-3 text-brand-ink shadow-[0_8px_16px_-8px_color-mix(in_srgb,var(--color-brand-3)_80%,transparent)] hover:brightness-105 transition-all disabled:opacity-40 shrink-0">
                      {buscando ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Search size={16} />}
                    </button>
                  )}
                </div>
              )}
              {!salonComunal && !propietario && (prefs.aptosFavoritos.length > 0 || prefs.aptosRecientes.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Apartamentos frecuentes">
                  {[...new Set([...prefs.aptosFavoritos, ...prefs.aptosRecientes])].slice(0, 10).map(clave => (
                    <button key={clave} type="button"
                      onClick={() => { setBusqueda(clave); setErrorBusqueda(''); buscarPropietario(clave) }}
                      className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-2 text-[11px] font-extrabold text-ink-2 hover:bg-tint-amber-2 hover:border-tint-amber-line active:scale-95 transition-all tabular-nums">
                      {prefs.aptosFavoritos.includes(clave) ? '★ ' : ''}T{clave.split('-')[0]} · {clave.split('-')[1]}
                    </button>
                  ))}
                </div>
              )}
              {!salonComunal && (
                <p className="mt-1.5 text-[11px] text-muted-ink ml-0.5">
                  Torre+nro: <span className="font-extrabold text-ink-2">5101</span> o <span className="font-extrabold text-ink-2">5-101</span>
                </p>
              )}
              {!salonComunal && errorBusqueda && <p className="mt-1 text-xs text-red-500 font-medium">{errorBusqueda}</p>}
              {!salonComunal && propietario && <input type="hidden" name="visita_a" value={`T${propietario.torre} Apto ${propietario.numero} - ${propietario.nombre}`} />}
            </div>

            {/* Placa */}
            <div>
              <label className={labelClass}><LabelIcon icon={Car} />Placa <span className="text-red-500">*</span></label>
              <div className="relative">
                <input
                  value={placa}
                  onChange={e => handlePlacaChange(e.target.value)}
                  placeholder="ABC-123"
                  maxLength={9}
                  className={`${inputClass} uppercase font-extrabold tracking-widest text-xl pr-10
                    ${errorPlaca ? 'border-red-300 focus:border-red-400 bg-red-50' : ''}
                    ${placaValida ? 'border-emerald-300 focus:border-emerald-400' : ''}`}
                />
                {placaValida && (
                  <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                )}
              </div>
              <div className="mt-1.5 min-h-[24px]">
                {errorPlaca ? (
                  <p className="text-[11px] text-red-500 font-semibold">{errorPlaca}</p>
                ) : placaValida ? (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ {placaInfo?.tipo === 'carro' ? 'Carro' : placaInfo?.tipo === 'electrica' ? 'Moto eléctrica' : 'Moto'} detectado
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => handlePlacaChange('ABC-123')}
                      className="text-[10px] text-ink-2 bg-surface-3 hover:bg-surface-3 px-2.5 py-1 rounded-md font-bold transition-colors">
                      ABC-123
                    </button>
                    <button type="button" onClick={() => handlePlacaChange('ABC-12A')}
                      className="text-[10px] text-ink-2 bg-surface-3 hover:bg-surface-3 px-2.5 py-1 rounded-md font-bold transition-colors">
                      ABC-12A
                    </button>
                    <button type="button" onClick={() => handlePlacaChange('ELECTRICA')}
                      className="inline-flex items-center gap-1 text-[10px] text-violet-600 dark:text-violet-300 bg-violet-50 hover:bg-violet-100 px-2.5 py-1 rounded-md font-bold transition-colors">
                      <Zap size={10} />ELÉCTRICA
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Confirmación propietario encontrado */}
          {propietario && (
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                <User size={13} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200 truncate">{propietario.nombre}</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400">Torre {propietario.torre} · Apto {propietario.numero}</p>
              </div>
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
            </div>
          )}

          {/* ── Fila 2: Tipo de vehículo + Vigilante ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Tipo de vehículo */}
            <div>
              <label className={labelClass}><LabelIcon icon={Car} />Tipo de vehículo <span className="text-red-500">*</span></label>
              <input type="hidden" name="tipo_vehiculo" value={tipoEfectivo} />
              <div className="grid grid-cols-2 gap-2">
                {(['carro', 'moto'] as const).map(tipo => {
                  const esEfectivo = tipoEfectivo === tipo
                  const bloqueadoPorPlaca = !!placaInfo?.tipo
                  return (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => !bloqueadoPorPlaca && setTipoVehiculo(tipo)}
                      className={`
                        flex flex-col items-center justify-center gap-1.5 h-[72px] rounded-xl border font-bold text-xs transition-all
                        ${esEfectivo
                          ? 'border-transparent bg-gradient-to-br from-brand to-brand-3 text-brand-ink shadow-[0_10px_18px_-10px_color-mix(in_srgb,var(--color-brand-3)_85%,transparent)]'
                          : 'border-line-soft bg-surface-3 text-faint hover:border-line'}
                        ${bloqueadoPorPlaca ? 'cursor-default' : 'cursor-pointer'}
                      `}
                    >
                      {tipo === 'carro' ? <Car size={22} /> : <Bike size={22} />}
                      <span className="uppercase tracking-wide text-[11px] font-extrabold">{tipo === 'carro' ? 'Carro' : 'Moto'}</span>
                    </button>
                  )
                })}
              </div>
              {placaInfo?.tipo && (
                <p className="text-[11px] text-muted-ink mt-1.5 ml-0.5">Detectado por la placa</p>
              )}
            </div>

            {cupo !== null && (sinCupo || adentro / (cupo || 1) >= cfg.alertas.capacidad.porcentaje / 100) && (
              <div role={sinCupo ? 'alert' : 'status'}
                className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border ${sinCupo ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100'}`}>
                <AlertCircle size={15} className={`shrink-0 mt-0.5 ${sinCupo ? 'text-red-500' : 'text-amber-500'}`} />
                <p className={`text-xs font-semibold ${sinCupo ? 'text-red-600 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'}`}>
                  {sinCupo
                    ? `Cupos de ${nombreTipo} agotados (${adentro} de ${cupo}). ${bloqueadoPorCupo ? 'No se puede registrar otra entrada.' : 'Puedes registrarlo, pero revisa antes de dejarlo entrar.'}`
                    : `Quedan pocos cupos de ${nombreTipo}: ${adentro} de ${cupo} ocupados.`}
                </p>
              </div>
            )}

            {/* Vigilante */}
            <div>
              <label className={labelClass}><LabelIcon icon={ShieldCheck} />Vigilante <span className="text-red-500">*</span></label>
              <select
                value={vigilanteId}
                onChange={e => setVigilanteId(e.target.value)}
                className={`${inputClass} cursor-pointer font-bold sm:h-[72px]
                  ${!vigilanteId ? 'border-brand-2 text-ink' : 'border-emerald-300'}`}
              >
                <option value="">— Tu nombre —</option>
                {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
              </select>
              {!vigilanteId && (
                <p className="mt-1.5 text-[11px] text-red-500 font-semibold">Obligatorio</p>
              )}
              {vigilanteId && (
                <p className="mt-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ {vigilantes.find(v => v.id === vigilanteId)?.nombre}
                </p>
              )}
            </div>
          </div>

          {/* Error general */}
          {errorSubmit && (
            <div className="flex items-center gap-2.5 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errorSubmit}</p>
            </div>
          )}

          <button type="submit" disabled={loading || !puedeGuardar}
            className="w-full h-14 rounded-xl bg-gradient-to-r from-brand to-brand-3 text-brand-ink text-sm font-extrabold
                       shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-3)_85%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all
                       disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2">
            {loading
              ? <><div className="w-4 h-4 border-2 border-brand-ink/30 border-t-brand-ink rounded-full animate-spin" />Guardando...</>
              : <><CheckCircle2 size={18} />Confirmar entrada</>}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}