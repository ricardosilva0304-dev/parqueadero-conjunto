'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

export default function ParkingGrid({ initialData }: { initialData: any[] }) {
  const [parqueaderos, setParqueaderos] = useState(initialData)
  const supabase = createClient()

  useEffect(() => {
    const channel = supabase
      .channel('realtime-puestos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, 
      async () => {
        const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
        if (data) setParqueaderos(data)
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
      {parqueaderos.map((p) => (
        <Card key={p.id} className={`transition-all ${p.estado === 'ocupado' ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
          <CardContent className="p-4 flex flex-col items-center justify-center text-center space-y-2">
            <span className="text-xs font-bold text-muted-foreground uppercase">{p.tipo_vehiculo}</span>
            <span className="text-2xl font-black">{p.numero_puesto}</span>
            <Badge className={p.estado === 'libre' ? 'bg-green-500' : 'bg-red-500'}>
              {p.estado === 'libre' ? 'LIBRE' : 'OCUPADO'}
            </Badge>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}