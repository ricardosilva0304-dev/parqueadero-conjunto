'use client'
import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getNextReceiptNumber, registrarVisitante, getVigilantes } from '@/app/visitantes/actions'
import { createClient } from '@/lib/supabase/client'
import { Plus, Search, User, X, Car, Bike, AlertCircle } from 'lucide-react'

const inputClass = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white placeholder:text-gray-300 text-gray-900 transition-colors`
const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

function parsearApto(texto: string): { torre: string; numero: string } | null {
  const limpio = texto.trim().replace(/\s/g, '')
  const conGuion = limpio.match(/^(\d+)-(\d+)$/)
  if (conGuion) return { torre: conGuion[1], numero: conGuion[2] }
  const directo = limpio.match(/^(\d)(\d{2,3})$/)
  if (directo) return { torre: directo[1], numero: directo[2] }
  return null
}

// ✅ FIX: Validación de formato de placa colombiana.
// Formatos aceptados (sin guion):
//   ABC123  — particular (3 letras + 3 dígitos)
//   AB12C   — moto antigua (2 letras + 2 dígitos + 1 letra)
//   ABCD12  — moto nueva (4 letras + 2 dígitos)
// El campo es opcional: vacío es válido (visitante a pie o sin placa conocida).
function validarPlaca(placa: string): { valida: boolean; mensaje: string } {
  const p = placa.trim().toUpperCase().replace(/-/g, '')
  if (p === '') return { valida: true, mensaje: '' }
  if (/^[A-Z]{3}\d{3}$/.test(p)) return { valida: true, mensaje: '' }
  if (/^[A-Z]{2}\d{2}[A-Z]$/.test(p)) return { valida: true, mensaje: '' }
  if (/^[A-Z]{4}\d{2}$/.test(p)) return { valida: true, mensaje: '' }
  if (p.length < 5) return { valida: false, mensaje: 'Placa muy corta' }
  return { valida: false, mensaje: 'Formato inválido. Ej: ABC-123 o AB-12C' }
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
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [vigilanteId, setVigilanteId] = useState('')
  const [tipoVehiculo, setTipoVehiculo] = useState<'carro' | 'moto'>('carro')
  const busquedaRef = useRef<HTMLInputElement>(null)
  const supabaseRef = useRef(createClient())
  const supabase = supabaseRef.current

  useEffect(() => {
    if (open) {
      getNextReceiptNumber().then(setRecibo)
      getVigilantes().then(setVigilantes)
      setBusqueda(''); setPropietario(null); setErrorBusqueda('')
      setErrorSubmit(''); setPlaca(''); setErrorPlaca('')
      setVigilanteId(''); setTipoVehiculo('carro')
      setTimeout(() => busquedaRef.current?.focus(), 100)
    }
  }, [open])

  const handlePlacaChange = (val: string) => {
    const upper = val.toUpperCase().replace(/[^A-Z0-9-]/g, '')
    setPlaca(upper)
    const { valida, mensaje } = validarPlaca(upper)
    setErrorPlaca(upper.trim() && !valida ? mensaje : '')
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

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!propietario) { setErrorBusqueda('Busca el propietario antes de registrar'); return }
    if (placa.trim()) {
      const { valida, mensaje } = validarPlaca(placa)
      if (!valida) { setErrorPlaca(mensaje); return }
    }
    setLoading(true); setErrorSubmit('')
    try {
      const formData = new FormData(e.currentTarget)
      const data = Object.fromEntries(formData)
      await registrarVisitante({
        ...data,
        placa: placa.trim() || null,
        numero_recibo: recibo,
        vigilante_entrada_id: vigilanteId || null,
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
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
          <Plus size={15} /> Registrar
        </button>
      </DialogTrigger>

      <DialogContent className="rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-gray-100">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-semibold text-gray-900">Registrar entrada</DialogTitle>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-gray-400">Recibo N°</span>
              <span className="text-xs font-mono font-bold text-gray-500">#</span>
              <input
                type="number" value={recibo}
                onChange={e => setRecibo(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-20 px-2 py-0.5 text-sm font-mono font-bold text-gray-700
                           border border-gray-200 rounded-md bg-white
                           focus:outline-none focus:border-gray-400 transition-colors
                           [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-5 py-4">

          {/* Apartamento */}
          <div className="mb-3">
            <label className={labelClass}>Apartamento <span className="text-red-400">*</span></label>
            <div className="flex gap-2">
              <input
                ref={busquedaRef} value={busqueda}
                onChange={e => { setBusqueda(e.target.value); setErrorBusqueda(''); setPropietario(null) }}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), buscarPropietario())}
                placeholder="5101 ó 5-101" className={inputClass} disabled={!!propietario}
              />
              {propietario ? (
                <button type="button" onClick={limpiarPropietario}
                  className="px-3 py-2.5 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors shrink-0">
                  <X size={15} />
                </button>
              ) : (
                <button type="button" onClick={buscarPropietario}
                  disabled={buscando || !busqueda.trim()}
                  className="px-3 py-2.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800 transition-colors disabled:opacity-40 shrink-0">
                  <Search size={15} />
                </button>
              )}
            </div>
            {propietario && (
              <div className="mt-1.5 flex items-center gap-2.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                  <User size={12} className="text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-800 truncate">{propietario.nombre}</p>
                  <p className="text-xs text-emerald-600">Torre {propietario.torre} · Apto {propietario.numero}</p>
                </div>
              </div>
            )}
            {errorBusqueda && <p className="mt-1 text-xs text-red-500">{errorBusqueda}</p>}
            {!propietario && !errorBusqueda && (
              <p className="mt-1 text-xs text-gray-400">Torre + apartamento: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span></p>
            )}
            {propietario && (
              <input type="hidden" name="visita_a"
                value={`T${propietario.torre} Apto ${propietario.numero} - ${propietario.nombre}`} />
            )}
          </div>

          {/* Placa + Celular */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className={labelClass}>
                Placa <span className="text-gray-300 font-normal normal-case tracking-normal">(opc.)</span>
              </label>
              <input
                value={placa}
                onChange={e => handlePlacaChange(e.target.value)}
                placeholder="ABC-123"
                maxLength={8}
                className={`${inputClass} uppercase ${errorPlaca ? 'border-red-300 focus:border-red-400' : ''}`}
              />
              {errorPlaca
                ? <p className="mt-1 text-xs text-red-500">{errorPlaca}</p>
                : placa && !errorPlaca
                  ? <p className="mt-1 text-xs text-emerald-600">✓ Formato válido</p>
                  : <p className="mt-1 text-xs text-gray-400">ABC-123 · AB-12C · ABCD12</p>
              }
            </div>
            <div>
              <label className={labelClass}>
                Celular <span className="text-gray-300 font-normal normal-case tracking-normal">(opc.)</span>
              </label>
              <input name="celular" placeholder="3XX XXX XXXX" type="tel" className={inputClass} />
            </div>
          </div>

          {/* Tipo + Vigilante */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <label className={labelClass}>Tipo <span className="text-red-400">*</span></label>
              <input type="hidden" name="tipo_vehiculo" value={tipoVehiculo} />
              <div className="grid grid-cols-2 gap-2 h-[72px]">
                {(['carro', 'moto'] as const).map(tipo => (
                  <button key={tipo} type="button" onClick={() => setTipoVehiculo(tipo)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 font-semibold text-xs transition-all capitalize
                      ${tipoVehiculo === tipo
                        ? 'border-gray-900 bg-gray-900 text-white shadow-md'
                        : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600'}`}>
                    {tipo === 'carro' ? <Car size={20} /> : <Bike size={20} />}
                    <span>{tipo}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass}>
                Vigilante <span className="text-gray-300 font-normal normal-case tracking-normal">(opc.)</span>
              </label>
              <select value={vigilanteId} onChange={e => setVigilanteId(e.target.value)}
                className={`${inputClass} h-[72px] cursor-pointer`}>
                <option value="">Sin asignar</option>
                {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
              </select>
            </div>
          </div>

          {errorSubmit && (
            <div className="flex items-center gap-2.5 px-4 py-3 mb-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600">{errorSubmit}</p>
            </div>
          )}

          <button type="submit" disabled={loading || !propietario || !!errorPlaca}
            className="w-full py-2.5 rounded-xl bg-gray-900 text-white text-sm font-semibold
                       hover:bg-gray-800 active:scale-[0.98] transition-all
                       disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2">
            {loading
              ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Guardando...</>
              : 'Guardar registro'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}