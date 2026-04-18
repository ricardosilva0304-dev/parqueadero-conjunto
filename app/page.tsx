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

    const fetch = async () => {
      const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
      if (data) setParqueaderos(data)
    }
    fetch()

    const ch = supabase.channel('dashboard_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, fetch)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  if (!listo) return null

  const total = parqueaderos.length
  const ocupados = parqueaderos.filter(p => p.estado === 'ocupado').length
  const libres = total - ocupados

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <div className="topbar" />
        <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 fade-in">

          <div>
            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Estado del parqueadero en tiempo real</p>
          </div>

          {/* Stats — 3 columnas siempre */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <StatCard label="Total" value={total} icon={<Car size={16} />} color="text-gray-500" />
            <StatCard label="Libres" value={libres} icon={<CheckCircle2 size={16} />} color="text-emerald-500" />
            <StatCard label="Ocupados" value={ocupados} icon={<XCircle size={16} />} color="text-red-400" />
          </div>

          {/* Grilla de puestos */}
          <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-3 sm:p-5 lg:p-6">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Mapa de puestos</h2>
              <div className="flex items-center gap-2 sm:gap-3 text-xs text-gray-400">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" /> Libre
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-400 inline-block shrink-0" /> Ocupado
                </span>
              </div>
            </div>
            <ParkingGrid initialData={parqueaderos} />
          </div>

        </main>
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, color }: any) {
  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-3 sm:p-4 lg:p-5">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-gray-400 font-medium truncate">{label}</p>
        <div className={`${color} shrink-0`}>{icon}</div>
      </div>
      <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">{value}</p>
    </div>
  )
}