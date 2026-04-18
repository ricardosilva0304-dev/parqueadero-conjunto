'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ParkingGrid({ initialData }: { initialData: any[] }) {
  const [parqueaderos, setParqueaderos] = useState(initialData)
  const supabase = createClient()

  useEffect(() => {
    const ch = supabase.channel('grid_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' },
        async () => {
          const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
          if (data) setParqueaderos(data)
        })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  if (!parqueaderos.length) {
    return (
      <p className="text-center text-gray-300 text-sm py-8">
        Sin puestos registrados. Agrega uno desde Supabase.
      </p>
    )
  }

  return (
    <div className="grid grid-cols-4 xs:grid-cols-5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5 sm:gap-2">
      {parqueaderos.map((p) => {
        const libre = p.estado === 'libre'
        return (
          <div key={p.id} className={`
            rounded-lg sm:rounded-xl border-2 p-2 sm:p-3 flex flex-col items-center gap-1 transition-all duration-300
            ${libre ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}
          `}>
            <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-gray-400 leading-none">
              {p.tipo_vehiculo === 'moto' ? 'Moto' : 'Auto'}
            </span>
            <span className="text-sm sm:text-base font-black text-gray-800 leading-none">{p.numero_puesto}</span>
            <div className={`w-1.5 h-1.5 rounded-full ${libre ? 'bg-emerald-500' : 'bg-red-400'}`} />
          </div>
        )
      })}
    </div>
  )
}