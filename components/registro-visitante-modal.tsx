'use client'
import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getNextReceiptNumber, registrarVisitante, getVigilantes } from '@/app/visitantes/actions'
import { createClient } from '@/lib/supabase/client'
import { Plus, Search, User, X, Car, Bike, AlertCircle, CheckCircle2, Zap } from 'lucide-react'

const inputClass = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const labelClass = "block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2"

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
  const busquedaRef = useRef<HTMLInputElement>(null)
  const supabase = useRef(createClient()).current

  useEffect(() => {
    if (open) {
      getNextReceiptNumber().then(setRecibo)
      getVigilantes().then(setVigilantes)
      setBusqueda(''); setPropietario(null); setErrorBusqueda('')
      setErrorSubmit(''); setPlaca(''); setErrorPlaca(''); setPlacaValida(false)
      setVigilanteId(''); setTipoVehiculo('carro')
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

  const buscarPropietario = async () => {
    if (!busqueda.trim()) return
    setBuscando(true); setErrorBusqueda(''); setPropietario(null)
    const parsed = parsearApto(busqueda)
    if (!parsed) { setErrorBusqueda('Formato inválido. Usa 5101 o 5-101'); setBuscando(false); return }
    const { data } = await supabase
      .from('apartamentos').select('titular_nombre, torre, numero')
      .eq('torre', parsed.torre).eq('numero', parsed.numero).single()
    if (!data?.titular_nombre) {
      setErrorBusqueda(`No se encontró propietario en T${parsed.torre} Apto ${parsed.numero}`)
    } else {
      setPropietario({ nombre: data.titular_nombre, torre: data.torre, numero: data.numero })
    }
    setBuscando(false)
  }

  const limpiarPropietario = () => {
    setPropietario(null); setBusqueda(''); setErrorBusqueda('')
    setTimeout(() => busquedaRef.current?.focus(), 50)
  }

  // Derivar tipo de vehículo de la placa cuando sea posible
  const placaInfo = placa.trim() ? validarPlaca(placa) : null
  const tipoEfectivo = placaInfo?.tipo === 'carro' ? 'carro'
    : placaInfo?.tipo === 'moto' || placaInfo?.tipo === 'electrica' ? 'moto'
      : tipoVehiculo

  const puedeGuardar = !!propietario && placaValida && !!vigilanteId

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!propietario) { setErrorBusqueda('Busca el apartamento antes de registrar'); return }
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
        <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 transition-colors shadow-sm active:scale-[0.97]">
          <Plus size={16} /> Registrar entrada
        </button>
      </DialogTrigger>

      <DialogContent className="rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-md max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-gray-100 bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle className="text-base font-black text-white">Registrar entrada</DialogTitle>
              <p className="text-xs text-white/50 mt-0.5">Rellena todos los campos obligatorios</p>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 rounded-xl px-3 py-1.5">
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

          {/* ── Apartamento ── */}
          <div>
            <label className={labelClass}>Apartamento <span className="text-red-400">*</span></label>
            <div className="flex gap-2">
              <input
                ref={busquedaRef} value={busqueda}
                onChange={e => { setBusqueda(e.target.value); setErrorBusqueda(''); setPropietario(null) }}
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
                <button type="button" onClick={buscarPropietario}
                  disabled={buscando || !busqueda.trim()}
                  className="px-4 py-3 rounded-xl bg-gray-900 text-white hover:bg-gray-800 transition-colors disabled:opacity-40 shrink-0 font-semibold text-sm">
                  {buscando ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Search size={15} />}
                </button>
              )}
            </div>

            {propietario ? (
              <div className="mt-2 flex items-center gap-3 px-3.5 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                  <User size={14} className="text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-black text-emerald-800 truncate">{propietario.nombre}</p>
                  <p className="text-xs text-emerald-600">Torre {propietario.torre} · Apto {propietario.numero}</p>
                </div>
                <CheckCircle2 size={16} className="text-emerald-500 ml-auto shrink-0" />
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-gray-400 ml-1">
                Torre + número: <span className="font-mono font-semibold text-gray-600">5101</span> o <span className="font-mono font-semibold text-gray-600">5-101</span>
              </p>
            )}
            {errorBusqueda && <p className="mt-1.5 text-xs text-red-500 font-medium ml-1">{errorBusqueda}</p>}
            {propietario && <input type="hidden" name="visita_a" value={`T${propietario.torre} Apto ${propietario.numero} - ${propietario.nombre}`} />}
          </div>

          {/* ── Placa ── */}
          <div>
            <label className={labelClass}>Placa <span className="text-red-400">*</span></label>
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
                <CheckCircle2 size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500" />
              )}
            </div>

            {/* Feedback de placa */}
            <div className="mt-2 space-y-1">
              {errorPlaca ? (
                <p className="text-xs text-red-500 font-semibold ml-1">{errorPlaca}</p>
              ) : placaValida ? (
                <p className="text-xs text-emerald-600 font-semibold ml-1">
                  ✓ {placaInfo?.tipo === 'carro' ? 'Carro' : placaInfo?.tipo === 'electrica' ? 'Moto eléctrica' : 'Moto'} detectado
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 ml-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-md font-mono">ABC-123</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-md font-mono">ABC-12A</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-md font-mono">
                    <Zap size={9} />ELECTRICA
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── Tipo de vehículo (manual si la placa no lo determina) ── */}
          {!placaInfo?.tipo && (
            <div>
              <label className={labelClass}>Tipo de vehículo <span className="text-red-400">*</span></label>
              <input type="hidden" name="tipo_vehiculo" value={tipoVehiculo} />
              <div className="grid grid-cols-2 gap-2">
                {(['carro', 'moto'] as const).map(tipo => (
                  <button key={tipo} type="button" onClick={() => setTipoVehiculo(tipo)}
                    className={`flex items-center justify-center gap-2.5 py-3.5 rounded-xl border-2 font-bold text-sm transition-all capitalize
                      ${tipoVehiculo === tipo
                        ? 'border-gray-900 bg-gray-900 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'}`}>
                    {tipo === 'carro' ? <Car size={20} /> : <Bike size={20} />}
                    {tipo}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Vigilante de entrada ── */}
          <div>
            <label className={labelClass}>
              Vigilante de entrada <span className="text-red-400">*</span>
            </label>
            <select
              value={vigilanteId}
              onChange={e => setVigilanteId(e.target.value)}
              className={`${inputClass} cursor-pointer font-semibold
                ${!vigilanteId ? 'border-red-200 bg-red-50 text-gray-400' : 'border-emerald-300'}`}
            >
              <option value="">— Selecciona tu nombre —</option>
              {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
            {!vigilanteId && (
              <p className="mt-1.5 text-xs text-red-500 font-medium ml-1">Obligatorio — selecciona quién registra</p>
            )}
          </div>

          {/* ── Celular (opcional) ── */}
          <div>
            <label className={labelClass}>
              Celular <span className="text-gray-300 font-normal normal-case tracking-normal">(opcional)</span>
            </label>
            <input name="celular" placeholder="3XX XXX XXXX" type="tel" className={inputClass} />
          </div>

          {/* Error general */}
          {errorSubmit && (
            <div className="flex items-center gap-2.5 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600 font-medium">{errorSubmit}</p>
            </div>
          )}

          {/* Resumen antes de guardar */}
          {puedeGuardar && (
            <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 space-y-1.5">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Resumen</p>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Placa</span>
                <span className="font-black text-gray-900 tracking-wider">{placa.toUpperCase()}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Vehículo</span>
                <span className="font-semibold text-gray-700 capitalize">{tipoEfectivo}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Visita a</span>
                <span className="font-semibold text-gray-700 truncate ml-4">{propietario?.nombre} · T{propietario?.torre}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Vigilante</span>
                <span className="font-semibold text-gray-700">{vigilantes.find(v => v.id === vigilanteId)?.nombre}</span>
              </div>
            </div>
          )}

          <button type="submit" disabled={loading || !puedeGuardar}
            className="w-full py-4 rounded-xl bg-gray-900 text-white text-sm font-black
                       hover:bg-gray-800 active:scale-[0.98] transition-all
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