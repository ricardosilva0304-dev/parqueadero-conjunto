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

      <div className="main-content min-w-0">
        <div className="topbar" />

        <main className="
          p-4 sm:p-6 lg:p-8 xl:p-10
          space-y-5 sm:space-y-6 lg:space-y-8
          fade-in max-w-screen-xl mx-auto
        ">

          {/* Header */}
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 leading-tight">
                Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Estado del parqueadero en tiempo real
              </p>
            </div>

            {/* Indicador de disponibilidad — solo md+ */}
            <div className="hidden sm:flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 self-start sm:self-auto">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${pctLibres > 50 ? 'bg-emerald-500' :
                    pctLibres > 20 ? 'bg-amber-400' : 'bg-red-400'
                  }`}
              />
              <span className="text-xs font-medium text-gray-600">
                {pctLibres}% disponible
              </span>
            </div>
          </div>

          {/* Stats — 3 cols siempre, tamaño adaptativo */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4">
            <StatCard
              label="Total"
              value={total}
              icon={<Car size={14} className="sm:hidden" />}
              iconMd={<Car size={18} className="hidden sm:block" />}
              color="text-gray-400"
            />
            <StatCard
              label="Libres"
              value={libres}
              icon={<CheckCircle2 size={14} className="sm:hidden" />}
              iconMd={<CheckCircle2 size={18} className="hidden sm:block" />}
              color="text-emerald-500"
              highlight="emerald"
            />
            <StatCard
              label="Ocupados"
              value={ocupados}
              icon={<XCircle size={14} className="sm:hidden" />}
              iconMd={<XCircle size={18} className="hidden sm:block" />}
              color="text-red-400"
              highlight="red"
            />
          </div>

          {/* Mapa de puestos */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Header del card */}
            <div className="
              flex items-center justify-between
              px-4 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-5
              border-b border-gray-50
            ">
              <h2 className="font-semibold text-gray-900 text-sm sm:text-base">
                Mapa de puestos
              </h2>

              <div className="flex items-center gap-3 sm:gap-4 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="hidden xs:inline">Libre</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
                  <span className="hidden xs:inline">Ocupado</span>
                </span>
              </div>
            </div>

            {/* Grid con scroll horizontal en pantallas muy pequeñas */}
            <div className="
              p-3 sm:p-5 lg:p-6
              overflow-x-auto
              [&::-webkit-scrollbar]:h-1.5
              [&::-webkit-scrollbar-track]:bg-gray-50
              [&::-webkit-scrollbar-thumb]:bg-gray-200
              [&::-webkit-scrollbar-thumb]:rounded-full
            ">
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

function StatCard({ label, value, icon, iconMd, color, highlight }: {
  label: string
  value: number
  icon: React.ReactNode
  iconMd: React.ReactNode
  color: string
  highlight?: 'emerald' | 'red'
}) {
  const highlightClasses = {
    emerald: 'border-emerald-100 bg-emerald-50/40',
    red: 'border-red-100 bg-red-50/40',
  }

  return (
    <div className={`
      rounded-xl sm:rounded-2xl border p-3 sm:p-4 lg:p-5
      transition-all duration-200
      ${highlight ? highlightClasses[highlight] : 'bg-white border-gray-100'}
    `}>
      {/* Icon + label row */}
      <div className="flex items-center justify-between mb-1.5 sm:mb-2.5">
        <p className="text-[10px] sm:text-xs text-gray-400 font-medium truncate leading-none">
          {label}
        </p>
        <div className={`${color} shrink-0 opacity-80`}>
          {icon}
          {iconMd}
        </div>
      </div>

      {/* Número grande */}
      <p className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 leading-none tabular-nums">
        {value}
      </p>
    </div>
  )
}