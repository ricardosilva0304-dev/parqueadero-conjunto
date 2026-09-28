'use client'
import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getNextReceiptNumber, registrarVisitante, getVigilantes } from '@/app/visitantes/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Plus, Search, User, X, Car, Bike, AlertCircle, CheckCircle2, Zap, PartyPopper,
  Building2, ShieldCheck, MessageSquare
} from 'lucide-react'

const inputClass = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const labelClass = "flex items-center gap-1.5 text-xs font-bold text-gray-500 uppercase tracking-widest mb-2"

/** Ícono pequeño a modo de "badge" redondo, para acompañar cada label del
 *  formulario — el mismo lenguaje visual que el resto de la app (íconos
 *  con fondo suave), aplicado aquí a los títulos de campo. */
function LabelIcon({ icon: Icon }: { icon: any }) {
  return (
    <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-gray-100 text-gray-400 shrink-0">
      <Icon size={10} />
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
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [vigilanteId, setVigilanteId] = useState('')
  const [tipoVehiculo, setTipoVehiculo] = useState<'carro' | 'moto'>('carro')
  const [salonComunal, setSalonComunal] = useState(false)
  const busquedaRef = useRef<HTMLInputElement>(null)
  const supabase = useRef(createClient()).current

  useEffect(() => {
    if (open) {
      getNextReceiptNumber().then(setRecibo)
      getVigilantes().then(setVigilantes)
      setBusqueda(''); setPropietario(null); setErrorBusqueda('')
      setErrorSubmit(''); setPlaca(''); setErrorPlaca(''); setPlacaValida(false)
      setVigilanteId(''); setTipoVehiculo('carro'); setSalonComunal(false)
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

  const puedeGuardar = (!!propietario || salonComunal) && placaValida && !!vigilanteId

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
      setOpen(false)
      onSuccess?.()
    } catch (err: any) {
      setErrorSubmit(err?.message || 'Error al registrar. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black shadow-[0_10px_20px_-10px_rgba(255,122,47,0.85)] hover:brightness-105 transition-all active:scale-[0.97]">
          <Plus size={16} className="shrink-0" /> Visitante
        </button>
      </DialogTrigger>

      <DialogContent className="rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-white/10 bg-[#161027]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <DialogTitle className="text-base font-black text-white">Registrar Visitante</DialogTitle>
              <p className="text-xs text-white/50 mt-0.5">Rellena todos los campos obligatorios</p>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 rounded-xl px-3 py-1.5 self-start">
              <span className="text-xs text-white/50 font-mono">Recibo #</span>
              <input
                type="number" value={recibo}
                onChange={e => setRecibo(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-16 bg-transparent text-sm font-mono font-black text-white text-right
                           focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-5">

          {/* ── Toggle: visita al salón comunal (sin residente) ── */}
          <button
            type="button"
            onClick={toggleSalonComunal}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all text-left
              ${salonComunal
                ? 'border-amber-400 bg-amber-50 shadow-sm'
                : 'border-gray-200 bg-white hover:border-gray-300'}`}
          >
            <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors
              ${salonComunal ? 'bg-amber-400 border-amber-400' : 'border-gray-300 bg-white'}`}>
              {salonComunal && <CheckCircle2 size={14} className="text-white" strokeWidth={3} />}
            </div>
            <PartyPopper size={18} className={salonComunal ? 'text-amber-500' : 'text-gray-300'} />
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-black ${salonComunal ? 'text-amber-800' : 'text-gray-600'}`}>
                Visita al salón comunal
              </p>
              <p className={`text-[11px] ${salonComunal ? 'text-amber-600' : 'text-gray-400'}`}>
                Evento o alquiler sin residente asociado
              </p>
            </div>
          </button>

          {/* ── Fila 1: Apartamento + Placa (apiladas en móvil) ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Apartamento / Salón comunal */}
            <div>
              <label className={labelClass}>
                <LabelIcon icon={Building2} />
                {salonComunal ? 'Visita a' : <>Apartamento <span className="text-red-400">*</span></>}
              </label>
              {salonComunal ? (
                <>
                  <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200 h-[46px]">
                    <PartyPopper size={15} className="text-amber-500 shrink-0" />
                    <span className="text-sm font-black text-amber-800 truncate">Salón comunal</span>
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
                    className={`${inputClass} ${propietario ? 'opacity-50' : ''}`}
                    disabled={!!propietario}
                  />
                  {propietario ? (
                    <button type="button" onClick={limpiarPropietario}
                      className="px-3 py-3 rounded-xl border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors shrink-0">
                      <X size={15} />
                    </button>
                  ) : (
                    <button type="button" onClick={() => buscarPropietario()}
                      disabled={buscando || !busqueda.trim()}
                      className="px-3 py-3 rounded-xl bg-[#161027] text-white hover:bg-[#1c1630] transition-colors disabled:opacity-40 shrink-0">
                      {buscando ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Search size={15} />}
                    </button>
                  )}
                </div>
              )}
              {!salonComunal && (
                <p className="mt-1 text-[11px] text-gray-400 ml-0.5">
                  Torre+nro: <span className="font-mono font-semibold text-gray-500">5101</span> o <span className="font-mono font-semibold text-gray-500">5-101</span>
                </p>
              )}
              {!salonComunal && errorBusqueda && <p className="mt-1 text-xs text-red-500 font-medium">{errorBusqueda}</p>}
              {!salonComunal && propietario && <input type="hidden" name="visita_a" value={`T${propietario.torre} Apto ${propietario.numero} - ${propietario.nombre}`} />}
            </div>

            {/* Placa */}
            <div>
              <label className={labelClass}><LabelIcon icon={Car} />Placa <span className="text-red-400">*</span></label>
              <div className="relative">
                <input
                  value={placa}
                  onChange={e => handlePlacaChange(e.target.value)}
                  placeholder="ABC-123"
                  maxLength={9}
                  className={`${inputClass} uppercase font-black tracking-widest text-xl pr-10
                    ${errorPlaca ? 'border-red-300 focus:border-red-400 bg-red-50' : ''}
                    ${placaValida ? 'border-emerald-300 focus:border-emerald-400' : ''}`}
                />
                {placaValida && (
                  <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                )}
              </div>
              <div className="mt-1 min-h-[18px]">
                {errorPlaca ? (
                  <p className="text-[11px] text-red-500 font-semibold">{errorPlaca}</p>
                ) : placaValida ? (
                  <p className="text-[11px] text-emerald-600 font-semibold">
                    ✓ {placaInfo?.tipo === 'carro' ? 'Carro' : placaInfo?.tipo === 'electrica' ? 'Moto eléctrica' : 'Moto'} detectado
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => handlePlacaChange('ABC-123')}
                      className="text-[10px] text-gray-500 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded-full font-mono font-semibold transition-colors">
                      ABC-123
                    </button>
                    <button type="button" onClick={() => handlePlacaChange('ABC-12A')}
                      className="text-[10px] text-gray-500 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded-full font-mono font-semibold transition-colors">
                      ABC-12A
                    </button>
                    <button type="button" onClick={() => handlePlacaChange('ELECTRICA')}
                      className="inline-flex items-center gap-1 text-[10px] text-violet-600 bg-violet-50 hover:bg-violet-100 px-2 py-1 rounded-full font-mono font-semibold transition-colors">
                      <Zap size={9} />ELÉCTRICA
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Confirmación propietario encontrado */}
          {propietario && (
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <User size={13} className="text-emerald-600" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-emerald-800 truncate">{propietario.nombre}</p>
                <p className="text-xs text-emerald-600">Torre {propietario.torre} · Apto {propietario.numero}</p>
              </div>
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
            </div>
          )}

          {/* ── Fila 2: Tipo de vehículo + Vigilante (apiladas en móvil) ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Tipo de vehículo — siempre visible con énfasis visual */}
            <div>
              <label className={labelClass}><LabelIcon icon={Car} />Tipo de vehículo <span className="text-red-400">*</span></label>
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
                        flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border-2 font-bold text-xs transition-all
                        ${esEfectivo
                          ? tipo === 'carro'
                            ? 'border-blue-500 bg-blue-500 text-white shadow-md shadow-blue-200'
                            : 'border-violet-500 bg-violet-500 text-white shadow-md shadow-violet-200'
                          : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'}
                        ${bloqueadoPorPlaca ? 'cursor-default' : 'cursor-pointer'}
                      `}
                    >
                      {tipo === 'carro'
                        ? <Car size={22} />
                        : <Bike size={22} />
                      }
                      <span className="uppercase tracking-wide text-[11px]">{tipo === 'carro' ? 'Carro' : 'Moto'}</span>
                    </button>
                  )
                })}
              </div>
              {placaInfo?.tipo && (
                <p className="text-[11px] text-gray-400 mt-1 ml-0.5">Detectado por la placa</p>
              )}
            </div>

            {/* Vigilante */}
            <div>
              <label className={labelClass}><LabelIcon icon={ShieldCheck} />Vigilante <span className="text-red-400">*</span></label>
              <select
                value={vigilanteId}
                onChange={e => setVigilanteId(e.target.value)}
                className={`${inputClass} cursor-pointer font-semibold py-3.5 sm:h-[88px] rounded-xl
                  ${!vigilanteId ? 'border-red-200 bg-red-50/60 text-gray-400' : 'border-emerald-300 bg-white'}`}
              >
                <option value="">— Tu nombre —</option>
                {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
              </select>
              {!vigilanteId && (
                <p className="mt-1 text-[11px] text-red-500 font-medium">Obligatorio</p>
              )}
              {vigilanteId && (
                <p className="mt-1 text-[11px] text-emerald-600 font-semibold">
                  ✓ {vigilantes.find(v => v.id === vigilanteId)?.nombre}
                </p>
              )}
            </div>
          </div>

          {/* Comentarios (opcional) */}
          <div>
            <label className={labelClass}><LabelIcon icon={MessageSquare} />Comentarios <span className="text-gray-300 font-normal normal-case">(opcional)</span></label>
            <textarea
              name="notas_internas"
              placeholder="Agrega alguna observación adicional…"
              rows={2}
              maxLength={200}
              className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 placeholder:text-gray-300 resize-none transition-colors"
            />
          </div>

          {/* Error general */}
          {errorSubmit && (
            <div className="flex items-center gap-2.5 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600 font-medium">{errorSubmit}</p>
            </div>
          )}

          <button type="submit" disabled={loading || !puedeGuardar}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black
                       shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105 active:scale-[0.98] transition-all
                       disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2 shadow-sm">
            {loading
              ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Guardando...</>
              : <><CheckCircle2 size={16} />Confirmar entrada</>}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}