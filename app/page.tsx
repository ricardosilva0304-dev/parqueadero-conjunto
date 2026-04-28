'use client'

import { useEffect, useState } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { Car, CheckCircle2, XCircle, Users, TrendingUp, ShieldCheck } from 'lucide-react'
import ParkingGrid from '@/components/parking-grid'

function hoyRango() {
  const hoy = new Date()
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 0, 0, 0).toISOString()
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 59, 59).toISOString()
  return { inicio, fin }
}

function formatPesos(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

function formatFechaHoy() {
  return new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function DashboardPage() {
  const [parqueaderos, setParqueaderos] = useState<any[]>([])
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [registrosHoy, setRegistrosHoy] = useState<any[]>([])
  const [listo, setListo] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const fetchParqueaderos = async () => {
      const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
      if (data) setParqueaderos(data)
    }

    const fetchRegistrosHoy = async () => {
      const { inicio, fin } = hoyRango()
      const { data } = await supabase
        .from('registros')
        .select('id, valor_cobrado, estado_pago, vigilante_entrada_id, estado_registro')
        .gte('fecha_entrada', inicio)
        .lte('fecha_entrada', fin)
      if (data) setRegistrosHoy(data)
    }

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.replace('/login'); return }

      // Cargar vigilantes una sola vez (no cambian con frecuencia)
      const { data: vigs } = await supabase
        .from('vigilantes')
        .select('id, nombre')
        .eq('activo', true)
        .order('nombre')
      if (vigs) setVigilantes(vigs)

      fetchParqueaderos()
      fetchRegistrosHoy()
      setListo(true)
    })

    // Tiempo real — parqueaderos
    const chParq = supabase.channel('dashboard_parq')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, fetchParqueaderos)
      .subscribe()

    // Tiempo real — registros del día
    const chReg = supabase.channel('dashboard_reg')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, fetchRegistrosHoy)
      .subscribe()

    // Tiempo real — vigilantes (por si el admin crea/elimina uno)
    const chVigs = supabase.channel('dashboard_vigs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vigilantes' }, async () => {
        const { data } = await supabase
          .from('vigilantes').select('id, nombre').eq('activo', true).order('nombre')
        if (data) setVigilantes(data)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(chParq)
      supabase.removeChannel(chReg)
      supabase.removeChannel(chVigs)
    }
  }, [])

  if (!listo) return null

  // ── Puestos ──────────────────────────────────────────────────
  const total = parqueaderos.length
  const ocupados = parqueaderos.filter(p => p.estado === 'ocupado').length
  const libres = total - ocupados
  const pctLibres = total > 0 ? Math.round((libres / total) * 100) : 0

  // ── Métricas del día ────────────────────────────────────────
  const totalVisitantesHoy = registrosHoy.length
  const totalGananciasHoy = registrosHoy.reduce((sum, r) => sum + (r.valor_cobrado || 0), 0)

  // ── Métricas por vigilante ──────────────────────────────────
  const statsVigilante = vigilantes.map(v => {
    const registros = registrosHoy.filter(r => r.vigilante_entrada_id === v.id)
    const ganancias = registros.reduce((sum, r) => sum + (r.valor_cobrado || 0), 0)
    return { ...v, visitantes: registros.length, ganancias }
  })

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar titulo="Dashboard" />

        <main className="w-full p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 fade-in">

          {/* Header */}
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight capitalize">
                {formatFechaHoy()}
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Estado del parqueadero en tiempo real
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-2 bg-white border border-gray-100 rounded-xl px-3 py-2 self-start sm:self-auto shadow-sm">
              <span className={`w-2 h-2 rounded-full shrink-0 ${pctLibres > 50 ? 'bg-emerald-500' : pctLibres > 20 ? 'bg-amber-400' : 'bg-red-400'}`} />
              <span className="text-xs font-medium text-gray-600">{pctLibres}% disponible</span>
            </div>
          </div>

          {/* Stats puestos */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4">
            <StatCard label="Total puestos" value={total} icon={<Car size={16} />} color="text-gray-400" />
            <StatCard label="Libres" value={libres} icon={<CheckCircle2 size={16} />} color="text-emerald-500" highlight="emerald" />
            <StatCard label="Ocupados" value={ocupados} icon={<XCircle size={16} />} color="text-red-400" highlight="red" />
          </div>

          {/* Resumen del día */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {/* Total visitantes */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                <Users size={20} className="text-blue-500" />
              </div>
              <div>
                <p className="text-xs text-gray-400 font-medium">Visitantes hoy</p>
                <p className="text-3xl font-black text-gray-900 tabular-nums leading-none mt-0.5">{totalVisitantesHoy}</p>
              </div>
            </div>

            {/* Total ganancias */}
            <div className="bg-gray-900 rounded-2xl shadow-sm p-4 sm:p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <TrendingUp size={20} className="text-white" />
              </div>
              <div>
                <p className="text-xs text-white/50 font-medium">Ganancias del día</p>
                <p className="text-2xl sm:text-3xl font-black text-white leading-none mt-0.5 tabular-nums">
                  {formatPesos(totalGananciasHoy)}
                </p>
              </div>
            </div>
          </div>

          {/* Tarjetas por vigilante */}
          {vigilantes.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 sm:px-5 sm:py-4 border-b border-gray-50">
                <ShieldCheck size={15} className="text-gray-400" />
                <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Actividad por vigilante — hoy</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-50">
                {statsVigilante.map(v => (
                  <div key={v.id} className="p-4 sm:p-5 space-y-3">
                    {/* Nombre */}
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                        <span className="text-xs font-bold text-gray-500">{v.nombre.charAt(0).toUpperCase()}</span>
                      </div>
                      <p className="font-semibold text-gray-900 text-sm truncate">{v.nombre}</p>
                    </div>
                    {/* Métricas */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-gray-50 p-3">
                        <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider mb-1">Visitantes</p>
                        <p className="text-2xl font-black text-gray-900 tabular-nums leading-none">{v.visitantes}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-[10px] text-emerald-600 font-medium uppercase tracking-wider mb-1">Ganancias</p>
                        <p className="text-base font-black text-emerald-700 leading-none tabular-nums">{formatPesos(v.ganancias)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Fila sin actividad si todos en 0 */}
              {statsVigilante.every(v => v.visitantes === 0) && (
                <div className="px-5 py-4 border-t border-gray-50">
                  <p className="text-xs text-gray-400 text-center">Sin registros hoy todavía</p>
                </div>
              )}
            </div>
          )}

          {/* Mapa de puestos */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-4 border-b border-gray-50">
              <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Mapa de puestos</h2>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" /> Libre
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" /> Ocupado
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