'use client'
import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getNextReceiptNumber, registrarVisitante, getVigilantes } from '@/app/visitantes/actions'
import { createClient } from '@/lib/supabase/client'
import { Plus, Search, User, X, Car, Bike } from 'lucide-react'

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

export default function RegistroVisitanteModal({ onSuccess }: { onSuccess?: () => void }) {
  const [open, setOpen] = useState(false)
  const [recibo, setRecibo] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [propietario, setPropietario] = useState<{ nombre: string; torre: string; numero: string } | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [errorBusqueda, setErrorBusqueda] = useState('')
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [vigilanteId, setVigilanteId] = useState('')
  const [tipoVehiculo, setTipoVehiculo] = useState<'carro' | 'moto'>('carro')
  const busquedaRef = useRef<HTMLInputElement>(null)
  const supabase = createClient()

  useEffect(() => {
    if (open) {
      getNextReceiptNumber().then(setRecibo)
      getVigilantes().then(setVigilantes)
      setBusqueda('')
      setPropietario(null)
      setErrorBusqueda('')
      setVigilanteId('')
      setTipoVehiculo('carro')
      setTimeout(() => busquedaRef.current?.focus(), 100)
    }
  }, [open])

  const buscarPropietario = async () => {
    if (!busqueda.trim()) return
    setBuscando(true)
    setErrorBusqueda('')
    setPropietario(null)

    const parsed = parsearApto(busqueda)
    if (!parsed) {
      setErrorBusqueda('Formato inválido. Usa 5101 o 5-101')
      setBuscando(false)
      return
    }

    const { data } = await supabase
      .from('apartamentos')
      .select('titular_nombre, torre, numero')
      .eq('torre', parsed.torre)
      .eq('numero', parsed.numero)
      .single()

    if (!data?.titular_nombre) {
      setErrorBusqueda(`No se encontró propietario en T${parsed.torre} Apto ${parsed.numero}`)
    } else {
      setPropietario({ nombre: data.titular_nombre, torre: data.torre, numero: data.numero })
    }
    setBuscando(false)
  }

  const limpiarPropietario = () => {
    setPropietario(null)
    setBusqueda('')
    setErrorBusqueda('')
    setTimeout(() => busquedaRef.current?.focus(), 50)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!propietario) { setErrorBusqueda('Busca el propietario antes de registrar'); return }
    setLoading(true)
    try {
      const formData = new FormData(e.currentTarget)
      const data = Object.fromEntries(formData)
      await registrarVisitante({
        ...data,
        numero_recibo: recibo,
        vigilante_entrada_id: vigilanteId || null,
      })
      setOpen(false)
      onSuccess?.()
    } catch { alert('Error al registrar. Intenta de nuevo.') }
    finally { setLoading(false) }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
          <Plus size={15} />
          Registrar
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden w-[calc(100vw-2rem)] sm:w-full max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-gray-100">
          <DialogTitle className="text-base font-semibold text-gray-900">Registrar entrada</DialogTitle>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-xs text-gray-400">Recibo N°</span>
            <span className="text-xs font-mono font-bold text-gray-500">#</span>
            <input
              type="number"
              value={recibo}
              onChange={e => setRecibo(Math.max(1, parseInt(e.target.value) || 1))}
              min={1}
              className="w-20 px-2 py-0.5 text-sm font-mono font-bold text-gray-700
                         border border-gray-200 rounded-md bg-white
                         focus:outline-none focus:border-gray-400 transition-colors
                         [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">

          {/* APARTAMENTO */}
          <div>
            <label className={labelClass}>Apartamento <span className="text-red-400">*</span></label>
            <div className="flex gap-2">
              <input
                ref={busquedaRef}
                value={busqueda}
                onChange={e => { setBusqueda(e.target.value); setErrorBusqueda(''); setPropietario(null) }}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), buscarPropietario())}
                placeholder="5101 ó 5-101"
                className={inputClass}
                disabled={!!propietario}
              />
              {propietario ? (
                <button type="button" onClick={limpiarPropietario}
                  className="px-3 py-2.5 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors">
                  <X size={15} />
                </button>
              ) : (
                <button type="button" onClick={buscarPropietario}
                  disabled={buscando || !busqueda.trim()}
                  className="px-3 py-2.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800 transition-colors disabled:opacity-40">
                  <Search size={15} />
                </button>
              )}
            </div>

            {propietario && (
              <div className="mt-2 flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                  <User size={13} className="text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-800 truncate">{propietario.nombre}</p>
                  <p className="text-xs text-emerald-600">Torre {propietario.torre} · Apto {propietario.numero}</p>
                </div>
              </div>
            )}

            {errorBusqueda && <p className="mt-1.5 text-xs text-red-500">{errorBusqueda}</p>}
            <p className="mt-1.5 text-xs text-gray-400">
              Torre + apartamento: <span className="font-mono">5101</span> o <span className="font-mono">5-101</span>
            </p>

            {propietario && (
              <input type="hidden" name="visita_a"
                value={`T${propietario.torre} Apto ${propietario.numero} - ${propietario.nombre}`} />
            )}
          </div>

          {/* PLACA Y TIPO */}
          <div className="space-y-4">
            <div>
              <label className={labelClass}>Placa <span className="text-red-400">*</span></label>
              <input name="placa" placeholder="ABC-123" required className={`${inputClass} uppercase`} />
            </div>
            <div>
              <label className={labelClass}>Tipo <span className="text-red-400">*</span></label>
              <input type="hidden" name="tipo_vehiculo" value={tipoVehiculo} />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTipoVehiculo('carro')}
                  className={`flex flex-col items-center justify-center gap-2 py-4 rounded-xl border-2 font-semibold text-sm transition-all
                    ${tipoVehiculo === 'carro'
                      ? 'border-gray-900 bg-gray-900 text-white shadow-md scale-[1.02]'
                      : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600'}`}
                >
                  <Car size={28} />
                  <span className="text-base">Carro</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTipoVehiculo('moto')}
                  className={`flex flex-col items-center justify-center gap-2 py-4 rounded-xl border-2 font-semibold text-sm transition-all
                    ${tipoVehiculo === 'moto'
                      ? 'border-gray-900 bg-gray-900 text-white shadow-md scale-[1.02]'
                      : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600'}`}
                >
                  <Bike size={28} />
                  <span className="text-base">Moto</span>
                </button>
              </div>
            </div>
          </div>

          {/* CELULAR */}
          <div>
            <label className={labelClass}>
              Celular <span className="text-gray-300 font-normal normal-case tracking-normal">(opcional)</span>
            </label>
            <input name="celular" placeholder="300 000 0000" type="tel" className={inputClass} />
          </div>

          {/* VIGILANTE DE ENTRADA */}
          <div>
            <label className={labelClass}>
              Vigilante que registra entrada
              <span className="text-gray-300 font-normal normal-case tracking-normal ml-1">(opcional)</span>
            </label>
            <select
              value={vigilanteId}
              onChange={e => setVigilanteId(e.target.value)}
              className={inputClass}
            >
              <option value="">Sin asignar</option>
              {vigilantes.map(v => (
                <option key={v.id} value={v.id}>{v.nombre}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading || !propietario}
            className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold
                       hover:bg-gray-800 active:scale-[0.98] transition-all mt-1
                       disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? 'Guardando...' : 'Guardar registro'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}