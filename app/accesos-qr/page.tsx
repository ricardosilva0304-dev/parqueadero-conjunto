'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { getHistorialAccesosQR } from '@/app/acceso-qr/actions'
import { fmtCol, hoyCol, fmtFechaTextoCol, fmtFechaCol } from '@/lib/utils'
import {
  LogIn, LogOut, Building2, Camera, Keyboard, ShieldCheck, User, Clock,
  Search, RefreshCw, Inbox, CalendarDays, ChevronDown, ChevronUp, X, CarFront, Bike
} from 'lucide-react'

/** "27 de sept de 2026" */
function fmtDia(iso: string) {
  return fmtCol(iso, { day: 'numeric', month: 'short', year: 'numeric', hour: undefined, minute: undefined })
}

/** "06:49 p. m." */
function fmtHora(iso: string) {
  return fmtCol(iso, { day: undefined, month: undefined, year: undefined, hour: '2-digit', minute: '2-digit', hour12: true })
}

/** Retorna YYYY-MM-DD de un ISO string en hora Colombia — para agrupar por día */
function fechaColDeISO(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

/** Resta `n` días a una fecha YYYY-MM-DD (en hora Colombia) */
function restarDias(fechaYMD: string, n: number): string {
  const d = new Date(fechaYMD + 'T12:00:00-05:00')
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

type RangoRapido = 'hoy' | 'ayer' | '7dias' | '30dias' | 'todo' | 'personalizado'

/** Traduce el filtro rápido de rango a fechas desde/hasta (YYYY-MM-DD) */
function rangoAFechas(rango: RangoRapido, desdeCustom: string, hastaCustom: string): { desde?: string; hasta?: string } {
  const hoy = hoyCol()
  switch (rango) {
    case 'hoy': return { desde: hoy, hasta: hoy }
    case 'ayer': { const ayer = restarDias(hoy, 1); return { desde: ayer, hasta: ayer } }
    case '7dias': return { desde: restarDias(hoy, 6), hasta: hoy }
    case '30dias': return { desde: restarDias(hoy, 29), hasta: hoy }
    case 'personalizado': return { desde: desdeCustom || undefined, hasta: hastaCustom || undefined }
    default: return {}
  }
}

type Acceso = {
  id: string
  tipo_acceso: 'entrada' | 'salida'
  apartamento_torre: string | null
  apartamento_numero: string | null
  placa: string | null
  tipo_vehiculo: string | null
  metodo: 'camara' | 'manual'
  fecha_acceso: string
  vigilante_nombre: string
  titular_o_arrendatario: string | null
}

// ── Tarjeta de un acceso (entrada / salida) ────────────────────
const IMG_VEHICULO: Record<string, string> = {
  carro: '/vehiculos/carro.png',
  moto: '/vehiculos/moto.png',
}

function TarjetaAcceso({ a }: { a: Acceso }) {
  const entrada = a.tipo_acceso === 'entrada'
  const esCarro = (a.tipo_vehiculo || '').toLowerCase() === 'carro'
  const tipoKey = esCarro ? 'carro' : 'moto'
  const [imgFalla, setImgFalla] = useState(false)

  return (
    <article
      className="relative overflow-hidden rounded-2xl bg-white border border-[#e6ecf7]
        shadow-[0_6px_22px_-10px_rgba(20,50,110,0.25)]"
    >
      {/* Barra lateral de color según el tipo de acceso */}
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1.5 ${entrada ? 'bg-[#2f7bff]' : 'bg-[#6f7f9f]'}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] pl-1.5">
        {/* 1 · Vehículo + apartamento */}
        <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 min-w-0">
          <div className="shrink-0 w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] rounded-2xl
            bg-gradient-to-br from-[#eef4ff] to-[#d9e7ff] flex items-center justify-center overflow-hidden">
            {imgFalla ? (
              esCarro
                ? <CarFront size={40} className="text-[#2f5fb8]" strokeWidth={1.6} />
                : <Bike size={40} className="text-[#2f5fb8]" strokeWidth={1.6} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={IMG_VEHICULO[tipoKey]}
                alt={esCarro ? 'Carro' : 'Moto'}
                onError={() => setImgFalla(true)}
                className="w-full h-full object-contain p-1.5"
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3ecfb] text-[#1f3f7a]
              px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">
              {esCarro ? <CarFront size={13} strokeWidth={2.4} /> : <Bike size={13} strokeWidth={2.4} />}
              {esCarro ? 'Carro' : 'Moto'}
            </span>

            <h3 className="text-[17px] sm:text-xl font-extrabold text-[#0f2447] leading-tight truncate">
              Torre {a.apartamento_torre || '—'} - Apto {a.apartamento_numero || '—'}
            </h3>

            <span className="inline-block rounded-lg border border-[#c9d6ee] bg-white px-2.5 py-0.5
              text-sm font-bold text-[#1f3f7a] tracking-wider">
              {a.placa || 'Sin placa'}
            </span>

            {a.titular_o_arrendatario && (
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-[#8a97b3] min-w-0">
                <User size={13} className="shrink-0" />
                <span className="truncate">{a.titular_o_arrendatario}</span>
              </p>
            )}
          </div>
        </div>

        {/* 2 · Tipo de acceso + fecha y hora */}
        <div className="flex flex-row md:flex-col items-center md:items-start justify-between md:justify-center
          gap-3 px-4 py-3 md:p-4 border-t md:border-t-0 md:border-l border-[#e9eef8]">
          <span
            className={`inline-flex items-center gap-2.5 rounded-full pl-1.5 pr-5 py-1.5 text-white
              text-sm sm:text-base font-extrabold uppercase tracking-wide shrink-0
              ${entrada
                ? 'bg-gradient-to-r from-[#2f7bff] to-[#4a97ff] shadow-[0_6px_14px_-6px_rgba(47,123,255,0.7)]'
                : 'bg-gradient-to-r from-[#6a7a9c] to-[#7a89aa]'}`}
          >
            <span className="w-8 h-8 rounded-full bg-white/95 flex items-center justify-center">
              {entrada
                ? <LogIn size={16} className="text-[#2f7bff]" strokeWidth={2.6} />
                : <LogOut size={16} className="text-[#6a7a9c]" strokeWidth={2.6} />}
            </span>
            {entrada ? 'Entrada' : 'Salida'}
          </span>

          <div className="space-y-1.5 text-sm font-medium text-[#2a3b5e] text-right md:text-left">
            <p className="flex items-center gap-2 justify-end md:justify-start">
              <CalendarDays size={16} className="text-[#8a97b3] shrink-0" />
              <span>{fmtDia(a.fecha_acceso)}</span>
            </p>
            <p className="flex items-center gap-2 justify-end md:justify-start">
              <Clock size={16} className="text-[#8a97b3] shrink-0" />
              <span>{fmtHora(a.fecha_acceso)}</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#a3aec6]">
                {a.metodo === 'camara' ? <Camera size={11} /> : <Keyboard size={11} />}
                {a.metodo === 'camara' ? 'QR' : 'Manual'}
              </span>
            </p>
          </div>
        </div>

        {/* 3 · Registrado por */}
        <div className="flex items-center gap-3 px-4 py-3 md:p-4 border-t md:border-t-0 md:border-l border-[#e9eef8] min-w-0">
          <span className="shrink-0 w-11 h-11 rounded-full bg-[#e8eefb] flex items-center justify-center">
            <ShieldCheck size={22} className="text-[#1f3f7a]" strokeWidth={2.2} />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-[#8a97b3] font-medium">Registrado por</p>
            <p className="text-sm sm:text-[15px] font-extrabold uppercase text-[#0f2447] leading-tight break-words">
              {a.vigilante_nombre}
            </p>
            <span className="inline-block rounded-full bg-[#e8eefb] text-[#6a7a9c] px-2.5 py-0.5 text-xs font-semibold">
              Vigilante
            </span>
          </div>
        </div>
      </div>
    </article>
  )
}

// ── Bloque de un día — mismo lenguaje visual que Historial ─────
function BloqueDiaQR({ fecha, accesos, esHoy, abiertoPorDefecto }: {
  fecha: string; accesos: Acceso[]; esHoy: boolean; abiertoPorDefecto: boolean
}) {
  const [expandido, setExpandido] = useState(abiertoPorDefecto)
  const entradas = accesos.filter(a => a.tipo_acceso === 'entrada').length
  const salidas = accesos.filter(a => a.tipo_acceso === 'salida').length
  const tituloFecha = fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long' })
  const fechaCorta = fmtFechaCol(fecha + 'T12:00:00', { day: '2-digit', month: '2-digit', year: 'numeric' })

  return (
    <div className={`rounded-2xl border overflow-hidden transition-all ${esHoy ? 'border-gray-900/20 shadow-sm' : 'border-gray-100'}`}>
      {/* Cabecera del día — siempre visible */}
      <button
        onClick={() => setExpandido(e => !e)}
        className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors
          ${esHoy ? 'bg-gray-900' : 'bg-white hover:bg-gray-50'}`}
      >
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0
          ${esHoy ? 'bg-white/15' : 'bg-gray-100'}`}>
          <CalendarDays size={15} className={esHoy ? 'text-white' : 'text-gray-500'} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-bold capitalize ${esHoy ? 'text-white' : 'text-gray-900'}`}>
              {tituloFecha}
            </span>
            {esHoy && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider">
                Hoy
              </span>
            )}
          </div>
          <p className={`text-[11px] mt-0.5 ${esHoy ? 'text-white/50' : 'text-gray-400'}`}>
            {fechaCorta} · {accesos.length} acceso{accesos.length !== 1 ? 's' : ''}
          </p>
        </div>

        {accesos.length > 0 && (
          <div className={`hidden sm:flex items-center gap-3 shrink-0 text-[11px] font-semibold ${esHoy ? 'text-white/70' : 'text-gray-400'}`}>
            <span className="flex items-center gap-1">
              <LogIn size={11} className={esHoy ? 'text-emerald-300' : 'text-emerald-500'} />{entradas}
            </span>
            <span className="flex items-center gap-1">
              <LogOut size={11} />{salidas}
            </span>
          </div>
        )}

        <div className={`shrink-0 ${esHoy ? 'text-white/50' : 'text-gray-300'}`}>
          {expandido ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {/* Contenido expandible */}
      {expandido && (
        <div className="bg-[#f4f7fc] border-t border-gray-100 p-2.5 sm:p-4 space-y-3">
          {accesos.map(a => <TarjetaAcceso key={a.id} a={a} />)}
        </div>
      )}
    </div>
  )
}

export default function AccesosQRPage() {
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [cargando, setCargando] = useState(true)
  const [isPending, startTransition] = useTransition()
  const [torre, setTorre] = useState('')
  const [tipoAcceso, setTipoAcceso] = useState<'todos' | 'entrada' | 'salida'>('todos')
  const [placa, setPlaca] = useState('')

  // Filtro de rango de fechas — por defecto los últimos 7 días, para que
  // el día de hoy siempre aparezca organizado arriba sin cargar todo el histórico.
  const [rango, setRango] = useState<RangoRapido>('7dias')
  const [mostrarPersonalizado, setMostrarPersonalizado] = useState(false)
  const [desdeCustom, setDesdeCustom] = useState('')
  const [hastaCustom, setHastaCustom] = useState('')

  const { desde, hasta } = rangoAFechas(rango, desdeCustom, hastaCustom)

  const cargar = useCallback(() => {
    startTransition(async () => {
      try {
        const data = await getHistorialAccesosQR({
          torre: torre.trim() || undefined,
          tipo_acceso: tipoAcceso,
          placa: placa.trim() || undefined,
          desde, hasta,
        })
        setAccesos(data as Acceso[])
      } catch { }
      setCargando(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [torre, tipoAcceso, placa, desde, hasta])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    const supabase = createClient()
    const ch = supabase.channel('accesos_qr_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accesos_qr' }, cargar)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [cargar])

  // Agrupar por día (fecha_acceso en hora Colombia), más reciente primero
  const grupos: Record<string, Acceso[]> = {}
  for (const a of accesos) {
    const dia = fechaColDeISO(a.fecha_acceso)
    if (!grupos[dia]) grupos[dia] = []
    grupos[dia].push(a)
  }
  const diasOrdenados = Object.keys(grupos).sort((a, b) => b.localeCompare(a))
  const hoy = hoyCol()

  const RANGOS: { v: RangoRapido; label: string }[] = [
    { v: 'hoy', label: 'Hoy' },
    { v: 'ayer', label: 'Ayer' },
    { v: '7dias', label: '7 días' },
    { v: '30dias', label: '30 días' },
    { v: 'todo', label: 'Todo' },
  ]

  return (
    <div className="min-h-dvh bg-[#f0f2f5]">
      <Sidebar />
      <div className="flex flex-col min-h-dvh lg:ml-64">
        <TopBar titulo="Accesos QR" />

        <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 fade-in">
          {/* Cabecera */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900">Accesos QR</h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Entradas y salidas de propietarios</p>
            </div>
            <button onClick={cargar} className="p-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-white transition-colors shrink-0">
              <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Filtros */}
          <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 space-y-3">
            {/* Búsqueda por torre / placa */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[140px]">
                <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                <input
                  value={torre} onChange={e => setTorre(e.target.value)}
                  placeholder="Torre (ej. 5)"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 text-gray-900 placeholder:text-gray-300"
                />
              </div>
              <div className="relative flex-1 min-w-[140px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                <input
                  value={placa} onChange={e => setPlaca(e.target.value.toUpperCase())}
                  placeholder="Placa"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 text-gray-900 placeholder:text-gray-300 uppercase"
                />
              </div>
              <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1">
                {(['todos', 'entrada', 'salida'] as const).map(t => (
                  <button key={t} onClick={() => setTipoAcceso(t)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all
                      ${tipoAcceso === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-700'}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtro por rango de días */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-50">
              <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wide shrink-0 mr-0.5">Periodo</span>
              <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1 flex-wrap">
                {RANGOS.map(r => (
                  <button key={r.v} onClick={() => { setRango(r.v); setMostrarPersonalizado(false) }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                      ${rango === r.v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-700'}`}>
                    {r.label}
                  </button>
                ))}
                <button onClick={() => { setMostrarPersonalizado(v => !v); setRango('personalizado') }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                    ${rango === 'personalizado' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-700'}`}>
                  <CalendarDays size={12} />Personalizado
                </button>
              </div>
            </div>

            {mostrarPersonalizado && rango === 'personalizado' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-gray-400">Desde</label>
                  <input type="date" value={desdeCustom} onChange={e => setDesdeCustom(e.target.value)}
                    max={hastaCustom || hoy}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 text-gray-700" />
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-gray-400">Hasta</label>
                  <input type="date" value={hastaCustom} onChange={e => setHastaCustom(e.target.value)}
                    min={desdeCustom} max={hoy}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 text-gray-700" />
                </div>
                {(desdeCustom || hastaCustom) && (
                  <button onClick={() => { setDesdeCustom(''); setHastaCustom('') }}
                    className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-red-500 transition-colors">
                    <X size={11} />Limpiar
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Lista agrupada por día */}
          {cargando ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
            </div>
          ) : accesos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 bg-white rounded-2xl border border-gray-100">
              <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                <Inbox size={26} strokeWidth={1.5} className="text-gray-200" />
              </div>
              <p className="text-sm font-semibold text-gray-400">Sin accesos en este periodo</p>
              <p className="text-xs text-gray-300 text-center px-6">Prueba con otro rango de fechas, o espera a que se escanee un QR de propietario en "Accesos"</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {diasOrdenados.map((dia, i) => (
                <BloqueDiaQR
                  key={dia}
                  fecha={dia}
                  accesos={grupos[dia]}
                  esHoy={dia === hoy}
                  abiertoPorDefecto={dia === hoy || i === 0}
                />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}