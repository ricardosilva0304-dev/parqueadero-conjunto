'use client'
import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getNextReceiptNumber, registrarVisitante } from '@/app/visitantes/actions'
import { PlusCircle } from 'lucide-react'

export default function RegistroVisitanteModal() {
  const [open, setOpen] = useState(false)
  const [recibo, setRecibo] = useState(0)

  useEffect(() => {
    if (open) getNextReceiptNumber().then(setRecibo)
  }, [open])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const data = Object.fromEntries(formData)
    await registrarVisitante({ ...data, numero_recibo: recibo })
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-emerald-500 hover:bg-emerald-600 gap-2">
          <PlusCircle size={18}/> Registrar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Registrar Visitante</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="grid gap-2">
            <Label>NÚMERO RECIBO:</Label>
            <Input value={recibo} disabled className="bg-slate-50 font-bold" />
          </div>
          <div className="grid gap-2">
            <Label>PLACA:</Label>
            <Input name="placa" placeholder="ABC-123" required className="uppercase" />
          </div>
          <div className="grid gap-2">
            <Label>CELULAR (OPCIONAL):</Label>
            <Input name="celular" placeholder="300..." />
          </div>
          <div className="grid gap-2">
            <Label>TIPO:</Label>
            <Select name="tipo_vehiculo" defaultValue="Carro">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Carro">Carro</SelectItem>
                <SelectItem value="Moto">Moto</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>VISITA A:</Label>
            <Input name="visita_a" placeholder="Apto / Nombre" required />
          </div>
          <Button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-600 h-12 text-lg">
            Guardar Registro
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}