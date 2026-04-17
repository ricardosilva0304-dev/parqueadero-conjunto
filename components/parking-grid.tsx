'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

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

  if (!parqueaderos.length) {
    return (
      <div className="py-12 text-center text-gray-400 text-sm">
        No hay puestos registrados. Agrega uno desde Supabase.
      </div>
    )
  }

  return (
    <div className="grid grid-cols-3 xs:grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2 sm:gap-3">
      {parqueaderos.map((p) => {
        const libre = p.estado === 'libre'
        return (
          <div
            key={p.id}
            className={`
              rounded-xl border-2 p-3 flex flex-col items-center gap-1.5
              transition-all duration-300
              ${libre
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-red-200 bg-red-50'
              }
            `}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              {p.tipo_vehiculo === 'moto' ? 'Moto' : 'Auto'}
            </span>
            <span className="text-lg font-black text-gray-800 leading-none">{p.numero_puesto}</span>
            <div className={`w-2 h-2 rounded-full ${libre ? 'bg-emerald-500' : 'bg-red-400'}`} />
          </div>
        )
      })}
    </div>
  )
}