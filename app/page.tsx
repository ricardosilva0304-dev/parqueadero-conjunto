import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/sidebar'
import { redirect } from 'next/navigation'
import { Car, CheckCircle2, XCircle } from 'lucide-react'
import ParkingGrid from '@/components/parking-grid'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', user.id).single()
  const { data: parqueaderos } = await supabase.from('parqueaderos').select('*').order('numero_puesto')

  const total = parqueaderos?.length || 0
  const ocupados = parqueaderos?.filter(p => p.estado === 'ocupado').length || 0
  const libres = total - ocupados

  return (
    <div className="app-layout">
      <Sidebar user={perfil} />
      <div className="main-content">
        <div className="topbar" />
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 fade-in">

          {/* Header */}
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">Estado actual del parqueadero en tiempo real</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <StatCard label="Total puestos" value={total} icon={<Car size={18} />} color="text-gray-600" />
            <StatCard label="Disponibles" value={libres} icon={<CheckCircle2 size={18} />} color="text-emerald-600" />
            <StatCard label="Ocupados" value={ocupados} icon={<XCircle size={18} />} color="text-red-500" />
          </div>

          {/* Grid parqueaderos */}
          <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-900">Mapa de puestos</h2>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  Libre
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
                  Ocupado
                </span>
              </div>
            </div>
            <ParkingGrid initialData={parqueaderos || []} />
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