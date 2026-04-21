'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { Car, CheckCircle2, XCircle } from 'lucide-react'
import ParkingGrid from '@/components/parking-grid'

export default function DashboardPage() {
  const [parqueaderos, setParqueaderos] = useState<any[]>([])
  const [listo, setListo] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return }
      setListo(true)
    })

    const fetchData = async () => {
      const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
      if (data) setParqueaderos(data)
    }
    fetchData()

    const ch = supabase.channel('dashboard_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, fetchData)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  if (!listo) return null

  const total = parqueaderos.length
  const ocupados = parqueaderos.filter(p => p.estado === 'ocupado').length
  const libres = total - ocupados
  const pctLibres = total > 0 ? Math.round((libres / total) * 100) : 0

  return (
    <div className="app-layout">
      <Sidebar />

      {/* min-w-0 evita que flex-child desborde */}
      <div className="main-content min-w-0">
        <div className="topbar" />

        <main className="w-full p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 fade-in">

          {/* Header */}
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight">
                Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Estado del parqueadero en tiempo real
              </p>
            </div>

            {/* Badge disponibilidad — solo sm+ */}
            <div className="hidden sm:flex items-center gap-2 bg-white border border-gray-100 rounded-xl px-3 py-2 self-start sm:self-auto shadow-sm">
              <span className={`w-2 h-2 rounded-full shrink-0 ${pctLibres > 50 ? 'bg-emerald-500' :
                  pctLibres > 20 ? 'bg-amber-400' : 'bg-red-400'
                }`} />
              <span className="text-xs font-medium text-gray-600">{pctLibres}% disponible</span>
            </div>
          </div>

          {/* Stats — siempre 3 columnas */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4">
            <StatCard label="Total" value={total} icon={<Car size={16} />} color="text-gray-400" />
            <StatCard label="Libres" value={libres} icon={<CheckCircle2 size={16} />} color="text-emerald-500" highlight="emerald" />
            <StatCard label="Ocupados" value={ocupados} icon={<XCircle size={16} />} color="text-red-400" highlight="red" />
          </div>

          {/* Mapa de puestos */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-4 border-b border-gray-50">
              <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Mapa de puestos</h2>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  Libre
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
                  Ocupado
                </span>
              </div>
            </div>

            <div className="p-3 sm:p-5 overflow-x-auto [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full">
              <div className="min-w-[280px]">
                <ParkingGrid initialData={parqueaderos} />
              </div>
            </div>
          </div>

        </main>
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, color, highlight }: {
  label: string
  value: number
  icon: React.ReactNode
  color: string
  highlight?: 'emerald' | 'red'
}) {
  const bg = {
    emerald: 'border-emerald-100 bg-emerald-50/50',
    red: 'border-red-100 bg-red-50/50',
  }

  return (
    <div className={`rounded-xl sm:rounded-2xl border p-3 sm:p-4 lg:p-5 transition-colors
      ${highlight ? bg[highlight] : 'bg-white border-gray-100'}`}>
      <div className="flex items-center justify-between mb-2 sm:mb-3">
        <p className="text-[10px] sm:text-xs text-gray-400 font-medium truncate">{label}</p>
        <div className={`${color} shrink-0`}>{icon}</div>
      </div>
      <p className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 leading-none tabular-nums">
        {value}
      </p>
    </div>
  )
}