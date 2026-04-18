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
    // Verificar sesión
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return }
      setListo(true)
    })

    // Cargar y suscribir en tiempo real
    const fetchData = async () => {
      const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
      if (data) setParqueaderos(data)
    }
    fetchData()

    const ch = supabase.channel('dashboard_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, fetchData)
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
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 fade-in">

          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">Estado actual del parqueadero en tiempo real</p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <StatCard label="Total puestos" value={total} icon={<Car size={18} />} color="text-gray-600" />
            <StatCard label="Disponibles" value={libres} icon={<CheckCircle2 size={18} />} color="text-emerald-600" />
            <StatCard label="Ocupados" value={ocupados} icon={<XCircle size={18} />} color="text-red-500" />
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-900">Mapa de puestos</h2>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Libre
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 inline-block" /> Ocupado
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
    <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs sm:text-sm text-gray-400 font-medium leading-tight">{label}</p>
        <div className={color}>{icon}</div>
      </div>
      <p className="text-2xl sm:text-3xl font-bold text-gray-900">{value}</p>
    </div>
  )
}