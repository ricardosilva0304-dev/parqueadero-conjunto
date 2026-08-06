'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/sidebar'
import { Car, Bike, TrendingUp, TrendingDown, CircleDot, Receipt, Users, CalendarDays } from 'lucide-react'
import { hoyCol, primerDiaMesCol, fmtFechaTextoCol, fmtFechaCol } from '@/lib/utils'

// ── Helpers ──────────────────────────────────────────────────
function formatPesos(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

function hoyRango() {
  const hoy = hoyCol()
  return { inicio: `${hoy}T00:00:00-05:00`, fin: `${hoy}T23:59:59-05:00` }
}

function diasDelMesActual(): string[] {
  const hoy = hoyCol()
  const primero = primerDiaMesCol()
  const dias: string[] = []
  const d = new Date(primero + 'T12:00:00-05:00')
  const fin = new Date(hoy + 'T12:00:00-05:00')
  while (d <= fin) {
    dias.push(d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }))
    d.setDate(d.getDate() + 1)
  }
  return dias
}

function nombreDiaCorto(fecha: string): string {
  return new Date(fecha + 'T12:00:00').toLocaleDateString('es-CO', {
    weekday: 'short',
    timeZone: 'America/Bogota',
  }).replace('.', '').slice(0, 3)
}

type DatosDia = { fecha: string; ingresos: number; registros: number }

// ── Mini sparkline SVG inline ─────────────────────────────────
function Sparkline({ datos, color = '#22c55e' }: { datos: number[]; color?: string }) {
  if (!datos.length) return null
  const max = Math.max(...datos, 1)
  const w = 100
  const h = 32
  const pts = datos.map((v, i) => {
    const x = (i / (datos.length - 1)) * w
    const y = h - (v / max) * h * 0.85 - 2
    return `${x},${y}`
  })
  const path = `M ${pts.join(' L ')}`
  const fill = `M ${pts[0]} L ${pts.join(' L ')} L ${w},${h} L 0,${h} Z`

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={fill} fill="url(#sg)" />
      <path d={path} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ── Gráfica de barras 7 días ──────────────────────────────────
function GraficaBarras({ datos, hoy }: { datos: DatosDia[]; hoy: string }) {
  const max = Math.max(...datos.map(d => d.ingresos), 1)

  return (
    <div className="h-full w-full overflow-x-auto overflow-y-hidden scrollbar-none">
      <div className="flex items-end gap-1.5 sm:gap-2 h-full sm:w-full">
        {datos.map((d) => {
          const esHoy = d.fecha === hoy
          const pct = max > 0 ? (d.ingresos / max) * 100 : 0
          const nombreDia = nombreDiaCorto(d.fecha)
          const tieneData = d.ingresos > 0

          return (
            <div key={d.fecha} className="w-9 shrink-0 sm:w-auto sm:flex-1 sm:shrink flex flex-col items-center gap-1.5 group relative">
              {/* Tooltip */}
              <div className={`
              absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-10
              bg-gray-900 text-white text-[10px] font-semibold rounded-lg px-2.5 py-1.5
              whitespace-nowrap pointer-events-none opacity-0 group-hover:opacity-100
              transition-opacity shadow-lg
            `}>
                <p className="text-white/60 capitalize">{fmtFechaTextoCol(d.fecha, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
                <p className="text-white mt-0.5">{formatPesos(d.ingresos)}</p>
                <p className="text-white/50">{d.registros} registro{d.registros !== 1 ? 's' : ''}</p>
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
              </div>

              {/* Valor encima */}
              <span className={`text-[9px] sm:text-[10px] font-bold leading-none tabular-nums
              ${esHoy ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'}
              ${tieneData ? 'opacity-100' : 'opacity-0'}
            `}>
                {d.ingresos >= 1000
                  ? `${Math.round(d.ingresos / 1000)}k`
                  : d.ingresos > 0
                    ? `${d.ingresos}`
                    : ''
                }
              </span>

              {/* Barra */}
              <div className="w-full relative flex items-end" style={{ height: '100px' }}>
                <div
                  className={`
                  w-full rounded-t-xl transition-all duration-700 ease-out relative overflow-hidden
                  ${esHoy
                      ? 'bg-gray-900'
                      : tieneData
                        ? 'bg-gray-200 dark:bg-neutral-700 group-hover:bg-gray-300'
                        : 'bg-gray-100 dark:bg-neutral-800'
                    }
                `}
                  style={{ height: `${Math.max(pct, tieneData ? 4 : 2)}%` }}
                >
                  {esHoy && tieneData && (
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent to-white/10" />
                  )}
                </div>
              </div>

              {/* Etiqueta día */}
              <span className={`text-[10px] sm:text-[11px] font-semibold capitalize leading-none
              ${esHoy ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'}
            `}>
                {esHoy ? 'Hoy' : nombreDia}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
export default function ResumenPage() {
  const [parqueaderos, setParqueaderos] = useState<any[]>([])
  const [registrosHoy, setRegistrosHoy] = useState<any[]>([])
  const [datos7Dias, setDatos7Dias] = useState<DatosDia[]>([])
  const [listo, setListo] = useState(false)
  const router = useRouter()

  const supabaseRef = useRef(createClient())
  const supabase = supabaseRef.current

  const dias = diasDelMesActual()
  const hoy = hoyCol()

  const fetchParqueaderos = useCallback(async () => {
    const { data } = await supabase.from('parqueaderos').select('*').order('numero_puesto')
    if (data) setParqueaderos(data)
  }, [supabase])

  const fetchRegistrosHoy = useCallback(async () => {
    const { inicio, fin } = hoyRango()
    const { data } = await supabase
      .from('registros')
      .select('id, valor_cobrado, estado_pago, tipo_vehiculo, estado_registro')
      .gte('fecha_entrada', inicio)
      .lte('fecha_entrada', fin)
    if (data) setRegistrosHoy(data)
  }, [supabase])

  const fetch7Dias = useCallback(async () => {
    const { data } = await supabase
      .from('registros')
      .select('fecha_salida, valor_cobrado, estado_registro')
      .eq('estado_registro', 'finalizado')
      .gte('fecha_salida', `${dias[0]}T00:00:00-05:00`)
      .lte('fecha_salida', `${dias[dias.length - 1]}T23:59:59-05:00`)

    if (!data) return

    const mapa: Record<string, DatosDia> = {}
    for (const dia of dias) mapa[dia] = { fecha: dia, ingresos: 0, registros: 0 }

    for (const r of data) {
      const diaKey = new Date(r.fecha_salida).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
      if (mapa[diaKey]) {
        mapa[diaKey].ingresos += r.valor_cobrado || 0
        mapa[diaKey].registros += 1
      }
    }

    setDatos7Dias(dias.map(d => mapa[d]))
  }, [supabase, dias[dias.length - 1]])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.replace('/login'); return }
      await Promise.all([fetchParqueaderos(), fetchRegistrosHoy(), fetch7Dias()])
      setListo(true)
    })

    const chParq = supabase.channel('resumen_parq')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parqueaderos' }, fetchParqueaderos)
      .subscribe()

    const chReg = supabase.channel('resumen_reg')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => {
        fetchRegistrosHoy()
        fetch7Dias()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(chParq)
      supabase.removeChannel(chReg)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!listo) return null

  // ── Puestos ──────────────────────────────────────────────
  const totalPuestos = parqueaderos.length
  const ocupados = parqueaderos.filter(p => p.estado === 'ocupado').length
  const libres = totalPuestos - ocupados
  const pctOcupado = totalPuestos > 0 ? Math.round((ocupados / totalPuestos) * 100) : 0

  // ── Métricas del día ────────────────────────────────────
  const registrosFinalizados = registrosHoy.filter(r => r.estado_registro === 'finalizado')
  const registrosActivos = registrosHoy.filter(r => r.estado_registro === 'activo')
  const totalGananciasHoy = registrosFinalizados.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
  const carrosHoy = registrosHoy.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length
  const motosHoy = registrosHoy.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length

  // ── Comparativa: ayer vs hoy ────────────────────────────
  const ingresoAyer = datos7Dias[datos7Dias.length - 2]?.ingresos || 0
  const ingresoHoy = datos7Dias[datos7Dias.length - 1]?.ingresos || 0
  const deltaPorc = ingresoAyer > 0
    ? Math.round(((ingresoHoy - ingresoAyer) / ingresoAyer) * 100)
    : ingresoHoy > 0 ? 100 : 0
  const sube = deltaPorc >= 0

  // ── Total semana ────────────────────────────────────────
  const totalSemana = datos7Dias.reduce((s, d) => s + d.ingresos, 0)
  const sparkData = datos7Dias.map(d => d.ingresos)

  const fechaHoyTexto = fmtFechaTextoCol(hoy, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="min-h-dvh bg-[#f0f2f5]">
      <Sidebar />
      <div className="flex flex-col min-h-dvh lg:ml-60">
        <TopBar titulo="Resumen" />

        <main className="p-3 sm:p-5 lg:p-8 space-y-4 fade-in">

          {/* ── Header ──────────────────────────────────────── */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900 dark:text-gray-100 capitalize">
                {fechaHoyTexto}
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 dark:text-gray-500 mt-0.5">
                Resumen en tiempo real
              </p>
            </div>
            {/* Indicador ocupación */}
            <div className="shrink-0 flex items-center gap-2 bg-white dark:bg-neutral-900 rounded-xl border border-gray-100 dark:border-neutral-800 px-3 py-2">
              <span className={`w-2 h-2 rounded-full shrink-0 ${pctOcupado >= 90 ? 'bg-red-400 animate-pulse' :
                pctOcupado >= 60 ? 'bg-amber-400' : 'bg-emerald-400'
                }`} />
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{libres} libres</span>
              <span className="text-xs text-gray-300 dark:text-gray-600">·</span>
              <span className="text-xs text-gray-400 dark:text-gray-500">{pctOcupado}% ocupado</span>
            </div>
          </div>

          {/* ── Fila 1: métricas clave del día ─────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">

            {/* Ingresos hoy — card grande negro */}
            <div className="col-span-2 bg-gray-900 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
              {/* Sparkline de fondo */}
              <div className="absolute inset-0 opacity-20 pt-2">
                <Sparkline datos={sparkData} color="#ffffff" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                      <Receipt size={15} className="text-white" />
                    </div>
                    <span className="text-xs text-white/50 font-medium">Ingresos hoy</span>
                  </div>
                  {/* Delta vs ayer */}
                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full
                    ${sube ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}
                  `}>
                    {sube ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {sube ? '+' : ''}{deltaPorc}% vs ayer
                  </span>
                </div>
                <p className="text-3xl sm:text-4xl font-black text-white tabular-nums leading-none">
                  {formatPesos(totalGananciasHoy)}
                </p>
                <p className="text-xs text-white/40 mt-2">
                  {registrosFinalizados.length} cobro{registrosFinalizados.length !== 1 ? 's' : ''} finalizados
                </p>
              </div>
            </div>

            {/* Vehículos activos ahora */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-neutral-800 flex items-center justify-center">
                  <CircleDot size={15} className="text-gray-500 dark:text-gray-400" />
                </div>
                <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">Dentro ahora</span>
              </div>
              <p className="text-3xl font-black text-gray-900 dark:text-gray-100 tabular-nums leading-none">{ocupados}</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">de {totalPuestos} puestos</p>
            </div>

            {/* Entradas hoy */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                  <Users size={15} className="text-blue-500" />
                </div>
                <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">Entradas hoy</span>
              </div>
              <p className="text-3xl font-black text-gray-900 dark:text-gray-100 tabular-nums leading-none">{registrosHoy.length}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[10px] text-blue-500 font-semibold flex items-center gap-0.5">
                  <Car size={9} />{carrosHoy}
                </span>
                <span className="text-[10px] text-violet-500 font-semibold flex items-center gap-0.5">
                  <Bike size={9} />{motosHoy}
                </span>
              </div>
            </div>
          </div>

          {/* ── Fila 2: Semana + gráfica de barras ─────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">

            {/* Resumen semana - izq */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-neutral-800 flex items-center justify-center">
                  <CalendarDays size={15} className="text-gray-500 dark:text-gray-400" />
                </div>
                <div>
                  <p className="text-xs text-gray-400 dark:text-gray-500 font-medium">Total del mes</p>
                  <p className="text-xl font-black text-gray-900 dark:text-gray-100 tabular-nums leading-none mt-0.5">
                    {formatPesos(totalSemana)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {datos7Dias.slice().reverse().map((d) => {
                  const esHoy = d.fecha === hoy
                  const pct = totalSemana > 0 ? (d.ingresos / totalSemana) * 100 : 0
                  return (
                    <div key={d.fecha} className="flex items-center gap-2.5">
                      <span className={`text-[10px] font-semibold w-7 capitalize shrink-0
                        ${esHoy ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'}`}>
                        {esHoy ? 'Hoy' : nombreDiaCorto(d.fecha)}
                      </span>
                      <div className="flex-1 h-1.5 bg-gray-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${esHoy ? 'bg-gray-900' : 'bg-gray-300'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className={`text-[10px] font-bold tabular-nums w-14 text-right shrink-0
                        ${esHoy ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'}`}>
                        {formatPesos(d.ingresos)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Gráfica de barras - der */}
            <div className="lg:col-span-2 bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-bold text-gray-900 dark:text-gray-100">Ingresos — mes actual</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                    {fmtFechaTextoCol(dias[0], { day: 'numeric', month: 'short' })} →{' '}
                    {fmtFechaTextoCol(hoy, { day: 'numeric', month: 'short' })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-gray-900 inline-block" />
                  <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">Hoy</span>
                  <span className="w-2.5 h-2.5 rounded-sm bg-gray-200 dark:bg-neutral-700 inline-block ml-1" />
                  <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">Días anteriores</span>
                </div>
              </div>
              <div className="h-40 sm:h-48">
                {datos7Dias.length > 0 && <GraficaBarras datos={datos7Dias} hoy={hoy} />}
              </div>
            </div>
          </div>

          {/* ── Fila 3: Estado de puestos visual ──────────── */}
          {parqueaderos.length > 0 && (
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm font-bold text-gray-900 dark:text-gray-100">Puestos</p>
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                    Libre ({libres})
                  </span>
                  <span className="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-gray-800 inline-block" />
                    Ocupado ({ocupados})
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {parqueaderos.map(p => {
                  const libre = p.estado !== 'ocupado'
                  return (
                    <div
                      key={p.id}
                      title={`Puesto ${p.numero_puesto}${!libre ? ' — Ocupado' : ''}`}
                      className={`
                        w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center
                        text-[10px] sm:text-[11px] font-black transition-colors
                        ${libre
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 border border-emerald-100 dark:border-emerald-800/40'
                          : 'bg-gray-900 text-white'
                        }
                      `}
                    >
                      {p.numero_puesto}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  )
}