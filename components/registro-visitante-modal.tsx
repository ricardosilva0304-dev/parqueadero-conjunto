'use client'
import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getNextReceiptNumber, registrarVisitante } from '@/app/visitantes/actions'
import { Plus } from 'lucide-react'

export default function RegistroVisitanteModal() {
  const [open, setOpen] = useState(false)
  const [recibo, setRecibo] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open) getNextReceiptNumber().then(setRecibo)
  }, [open])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    try {
      const formData = new FormData(e.currentTarget)
      const data = Object.fromEntries(formData)
      await registrarVisitante({ ...data, numero_recibo: recibo })
      setOpen(false)
    } catch { alert('Error al registrar. Intenta de nuevo.') }
    finally { setLoading(false) }
  }

  const inputClass = `
    w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
    focus:outline-none focus:border-gray-400 focus:ring-0
    bg-white placeholder:text-gray-300 text-gray-900
    transition-colors
  `
  const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
          <Plus size={15} />
          Registrar
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md rounded-2xl border-gray-100 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-gray-100">
          <DialogTitle className="text-base font-semibold text-gray-900">Registrar entrada</DialogTitle>
          <p className="text-xs text-gray-400 mt-0.5">Recibo N° <span className="font-mono font-bold text-gray-700">#{recibo}</span></p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Placa</label>
              <input name="placa" placeholder="ABC-123" required className={`${inputClass} uppercase`} />
            </div>
            <div>
              <label className={labelClass}>Tipo</label>
              <Select name="tipo_vehiculo" defaultValue="Carro">
                <SelectTrigger className="border-gray-200 text-sm h-10 rounded-lg focus:ring-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Carro">Carro</SelectItem>
                  <SelectItem value="Moto">Moto</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Visita a (apto / nombre)</label>
            <input name="visita_a" placeholder="Apto 501 / Juan García" required className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Celular (opcional)</label>
            <input name="celular" placeholder="300 000 0000" type="tel" className={inputClass} />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold
                       hover:bg-gray-800 active:scale-[0.98] transition-all
                       disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {loading ? 'Guardando...' : 'Guardar registro'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}