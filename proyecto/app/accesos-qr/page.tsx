'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { getHistorialAccesosQR } from '@/app/acceso-qr/actions'
import { fmtCol, hoyCol, fmtFechaTextoCol } from '@/lib/utils'
import {
  LogIn, LogOut, Building2, Camera, Keyboard, ShieldCheck, Clock,
  Search, RefreshCw, Inbox, CarFront, Bike, QrCode, CalendarDays, X
} from 'lucide-react'

/** "06:49 p. m." */
function fmtHora(iso: string) {
  return fmtCol(iso, { day: undefined, month: undefined, year: undefined, hour: '2-digit', minute: '2-digit', hour12: true })
}

/** "27 de sept de 2026" */
function fmtDia(iso: string) {
  return fmtCol(iso, { day: 'numeric', month: 'short', year: 'numeric', hour: undefined, minute: undefined })
}

/** YYYY-MM-DD de un ISO en hora Colombia — para agrupar por día */
function fechaColDeISO(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

/** Resta `n` días a una fecha YYYY-MM-DD (en hora Colombia) */
function restarDias(fechaYMD: string, n: number): string {
  const d = new Date(fechaYMD + 'T12:00:00-05:00')
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

type RangoRapido = 'ayer' | 'hoy' | '7dias' | '30dias' | 'personalizado'

const RANGOS: { v: Exclude<RangoRapido, 'personalizado'>; label: string }[] = [
  { v: 'ayer', label: 'Ayer' },
  { v: 'hoy', label: 'Hoy' },
  { v: '7dias', label: '7 días' },
  { v: '30dias', label: '30 días' },
]

/** Traduce el filtro rápido a fechas desde/hasta (YYYY-MM-DD, hora Colombia) */
function rangoAFechas(rango: RangoRapido, desdeCustom: string, hastaCustom: string): { desde?: string; hasta?: string } {
  const hoy = hoyCol()
  switch (rango) {
    case 'hoy': return { desde: hoy, hasta: hoy }
    case 'ayer': { const ayer = restarDias(hoy, 1); return { desde: ayer, hasta: ayer } }
    case '7dias': return { desde: restarDias(hoy, 6), hasta: hoy }
    case '30dias': return { desde: restarDias(hoy, 29), hasta: hoy }
    case 'personalizado': return { desde: desdeCustom || undefined, hasta: hastaCustom || undefined }
  }
}

// La consulta del servidor devuelve como máximo este número de accesos
const LIMITE_CONSULTA = 500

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

// ── Piezas visuales (mismo lenguaje que Reportes) ───────────────
const POR_PAGINA = 50

function PillAcceso({ entrada, compacto = false }: { entrada: boolean; compacto?: boolean }) {
  const grad = entrada
    ? 'bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] shadow-[0_6px_14px_-8px_rgba(255,122,47,0.8)]'
    : 'bg-gradient-to-r from-[#9333ea] to-[#4c1d95] text-white shadow-[0_6px_14px_-8px_rgba(76,29,149,0.6)]'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg font-extrabold uppercase tracking-wide whitespace-nowrap
      ${compacto ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'} ${grad}`}>
      {entrada ? <LogIn size={compacto ? 10 : 12} strokeWidth={2.8} /> : <LogOut size={compacto ? 10 : 12} strokeWidth={2.8} />}
      {entrada ? 'Entrada' : 'Salida'}
    </span>
  )
}

function ChipVehiculo({ carro, compacto = false }: { carro: boolean; compacto?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg font-bold whitespace-nowrap
      ${compacto ? 'px-2 py-0.5 text-[10px]' : 'px-2 py-1 text-xs'}
      ${carro ? 'bg-[#fff3df] text-[#a35400]' : 'bg-fuchsia-50 text-fuchsia-700'}`}>
      {carro ? <CarFront size={compacto ? 10 : 11} /> : <Bike size={compacto ? 10 : 11} />}
      {carro ? 'Carro' : 'Moto'}
    </span>
  )
}

/** Fila de tabla — una sola línea por acceso (escritorio / tablet) */
function FilaAcceso({ a, mostrarFecha }: { a: Acceso; mostrarFecha: boolean }) {
  const entrada = a.tipo_acceso === 'entrada'
  const carro = (a.tipo_vehiculo || '').toLowerCase() === 'carro'
  return (
    <tr className="hover:bg-[#faf8fd]/80 transition-colors">
      <td className="px-4 py-3"><PillAcceso entrada={entrada} /></td>
      <td className="px-4 py-3 font-black text-[#1c1630] tracking-widest text-sm whitespace-nowrap">{a.placa || <span className="text-[#c3bbd9] font-bold tracking-normal">Sin placa</span>}</td>
      <td className="px-4 py-3"><ChipVehiculo carro={carro} /></td>
      <td className="px-4 py-3 text-sm font-bold text-[#1c1630] whitespace-nowrap">
        T{a.apartamento_torre || '—'} · Apto {a.apartamento_numero || '—'}
      </td>
      <td className="px-4 py-3 text-xs font-semibold uppercase text-[#5b4a8a] max-w-[200px] hidden lg:table-cell">
        <span className="block truncate" title={a.titular_o_arrendatario || ''}>{a.titular_o_arrendatario || <span className="text-[#c3bbd9]">—</span>}</span>
      </td>
      {mostrarFecha && (
        <td className="px-4 py-3 text-xs text-[#5b4a8a] whitespace-nowrap">{fmtDia(a.fecha_acceso)}</td>
      )}
      <td className="px-4 py-3 text-xs text-[#5b4a8a] whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <Clock size={11} className="text-[#8a80a6]" />{fmtHora(a.fecha_acceso)}
        </span>
      </td>
      <td className="px-4 py-3 hidden md:table-cell">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8a80a6] whitespace-nowrap">
          {a.metodo === 'camara' ? <Camera size={12} /> : <Keyboard size={12} />}
          {a.metodo === 'camara' ? 'QR' : 'Manual'}
        </span>
      </td>
      <td className="px-4 py-3 hidden xl:table-cell">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#1c1630] whitespace-nowrap">
          <ShieldCheck size={13} className="text-[#8a80a6] shrink-0" />{a.vigilante_nombre || '—'}
        </span>
      </td>
    </tr>
  )
}

/** Tarjeta compacta (móvil) — dos líneas, sin imagen */
function TarjetaAccesoMobile({ a }: { a: Acceso }) {
  const entrada = a.tipo_acceso === 'entrada'
  const carro = (a.tipo_vehiculo || '').toLowerCase() === 'carro'
  return (
    <div className="relative overflow-hidden bg-white rounded-2xl border border-[#e8e3f2] pl-4 pr-3.5 py-3">
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${entrada ? 'from-[#ffb020] to-[#ff7a2f]' : 'from-[#9333ea] to-[#4c1d95]'}`} />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PillAcceso entrada={entrada} compacto />
          <span className="font-black text-[#1c1630] tracking-widest text-sm truncate">{a.placa || 'Sin placa'}</span>
        </div>
        <ChipVehiculo carro={carro} compacto />
      </div>
      <div className="flex items-center justify-between gap-2 mt-2">
        <p className="text-xs font-bold text-[#1c1630] truncate min-w-0">
          T{a.apartamento_torre || '—'} · Apto {a.apartamento_numero || '—'}
          {a.titular_o_arrendatario && <span className="font-semibold uppercase text-[#8a80a6]"> · {a.titular_o_arrendatario}</span>}
        </p>
        <p className="flex items-center gap-1 text-[11px] font-semibold text-[#8a80a6] shrink-0 whitespace-nowrap">
          <Clock size={11} />{fmtHora(a.fecha_acceso)}
          {a.metodo === 'camara' ? <Camera size={10} className="text-[#b3aac8]" /> : <Keyboard size={10} className="text-[#b3aac8]" />}
        </p>
      </div>
    </div>
  )
}

/** Separador de día para la lista móvil (rangos de varios días) */
function CabeceraDia({ fecha, total, esHoy }: { fecha: string; total: number; esHoy: boolean }) {
  return (
    <div className="flex items-center gap-2 px-1 pt-1">
      <CalendarDays size={13} className={esHoy ? 'text-[#c2600a]' : 'text-[#8a80a6]'} />
      <span className="text-xs font-black text-[#1c1630] capitalize">
        {fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}
      </span>
      {esHoy && (
        <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-[9px] font-black uppercase tracking-wider">Hoy</span>
      )}
      <span className="text-[11px] font-semibold text-[#8a80a6] ml-auto">{total} acceso{total !== 1 ? 's' : ''}</span>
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
  const [visibleN, setVisibleN] = useState(POR_PAGINA)

  // Periodo — por defecto solo el día de hoy (hora Colombia)
  const [rango, setRango] = useState<RangoRapido>('hoy')
  const [desdeCustom, setDesdeCustom] = useState('')
  const [hastaCustom, setHastaCustom] = useState('')

  const hoy = hoyCol()
  const { desde, hasta } = rangoAFechas(rango, desdeCustom, hastaCustom)
  const variosDias = rango === '7dias' || rango === '30dias' || rango === 'personalizado'

  const elegirPersonalizado = () => {
    // Al abrir "Personalizado" arrancamos con hoy, para no consultar todo el histórico
    if (!desdeCustom && !hastaCustom) { setDesdeCustom(hoy); setHastaCustom(hoy) }
    setRango('personalizado')
  }

  const textoPeriodo =
    rango === 'hoy' ? fmtFechaTextoCol(hoy, { weekday: 'long', day: 'numeric', month: 'long' })
      : rango === 'ayer' ? fmtFechaTextoCol(restarDias(hoy, 1), { weekday: 'long', day: 'numeric', month: 'long' })
        : rango === '7dias' ? 'Últimos 7 días'
          : rango === '30dias' ? 'Últimos 30 días'
            : desde && hasta
              ? (desde === hasta
                ? fmtFechaTextoCol(desde, { day: 'numeric', month: 'long', year: 'numeric' })
                : `${fmtFechaTextoCol(desde, { day: 'numeric', month: 'short' })} – ${fmtFechaTextoCol(hasta, { day: 'numeric', month: 'short', year: 'numeric' })}`)
              : 'Rango personalizado'
  const textoVacio = rango === 'hoy' ? 'hoy' : rango === 'ayer' ? 'ayer' : 'en este periodo'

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
  // Al cambiar filtros, volver a la primera página
  useEffect(() => { setVisibleN(POR_PAGINA) }, [torre, tipoAcceso, placa, desde, hasta])

  useEffect(() => {
    const supabase = createClient()
    const ch = supabase.channel('accesos_qr_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accesos_qr' }, cargar)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [cargar])

  // Más reciente primero (la consulta ya viene ordenada, por seguridad se reordena)
  const ordenados = [...accesos].sort((x, y) => y.fecha_acceso.localeCompare(x.fecha_acceso))
  const visibles = ordenados.slice(0, visibleN)
  const totalEntradas = accesos.filter(a => a.tipo_acceso === 'entrada').length
  const totalSalidas = accesos.length - totalEntradas

  // Agrupación por día — solo para la vista móvil cuando el rango abarca varios días
  const grupos: Record<string, Acceso[]> = {}
  for (const a of visibles) (grupos[fechaColDeISO(a.fecha_acceso)] ||= []).push(a)
  const diasVisibles = Object.keys(grupos).sort((x, y) => y.localeCompare(x))

  return (
    <div className="min-h-dvh bg-[#f4f1f9]">
      <Sidebar />
      <div className="flex flex-col min-h-dvh lg:ml-64">
        <TopBar titulo="Accesos QR" />

        <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 fade-in">
          {/* Cabecera */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                <QrCode size={20} className="text-[#2a1600]" strokeWidth={2.4} />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-[#1c1630] leading-tight">Accesos QR</h1>
                <p className="text-xs sm:text-sm text-[#8a80a6] mt-0.5 capitalize">Entradas y salidas de propietarios · {textoPeriodo}</p>
              </div>
            </div>
            <button onClick={cargar} className="p-2.5 rounded-xl border border-[#e8e3f2] text-[#8a80a6] hover:text-[#1c1630] hover:bg-white transition-colors shrink-0">
              <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Filtros */}
          <div className="bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-3 sm:p-4 space-y-3">
            {/* Búsqueda por torre / placa */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[140px]">
                <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b3aac8]" />
                <input
                  value={torre} onChange={e => setTorre(e.target.value)}
                  placeholder="Torre (ej. 5)"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#e8e3f2] focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 text-[#1c1630] placeholder:text-[#b3aac8] transition-all"
                />
              </div>
              <div className="relative flex-1 min-w-[140px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b3aac8]" />
                <input
                  value={placa} onChange={e => setPlaca(e.target.value.toUpperCase())}
                  placeholder="Placa"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#e8e3f2] focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 text-[#1c1630] placeholder:text-[#b3aac8] uppercase transition-all"
                />
              </div>
              <div className="flex items-center gap-1 bg-[#f4f1f9] rounded-xl p-1">
                {(['todos', 'entrada', 'salida'] as const).map(t => (
                  <button key={t} onClick={() => setTipoAcceso(t)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all
                      ${tipoAcceso === t
                        ? t === 'entrada' ? 'bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] shadow-sm'
                          : t === 'salida' ? 'bg-gradient-to-r from-[#9333ea] to-[#4c1d95] text-white shadow-sm'
                            : 'bg-[#161027] text-white shadow-sm'
                        : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                    {t === 'entrada' && <LogIn size={12} />}
                    {t === 'salida' && <LogOut size={12} />}
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtro por periodo */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#f4f1f9]">
              <span className="text-[11px] font-bold text-[#b3aac8] uppercase tracking-wide shrink-0 mr-0.5">Periodo</span>
              <div className="flex items-center gap-1 bg-[#f4f1f9] rounded-xl p-1 flex-wrap">
                {RANGOS.map(r => (
                  <button key={r.v} onClick={() => setRango(r.v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                      ${rango === r.v ? 'bg-[#161027] text-white shadow-sm' : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                    {r.label}
                  </button>
                ))}
                <button onClick={elegirPersonalizado}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                    ${rango === 'personalizado' ? 'bg-[#161027] text-white shadow-sm' : 'text-[#8a80a6] hover:text-[#1c1630]'}`}>
                  <CalendarDays size={12} />Personalizado
                </button>
              </div>
            </div>

            {rango === 'personalizado' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-bold text-[#8a80a6]">Desde</label>
                  <input type="date" value={desdeCustom} onChange={e => setDesdeCustom(e.target.value)}
                    max={hastaCustom || hoy}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-[#e8e3f2] focus:outline-none focus:border-[#ffb020] text-[#5b4a8a] bg-white" />
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-bold text-[#8a80a6]">Hasta</label>
                  <input type="date" value={hastaCustom} onChange={e => setHastaCustom(e.target.value)}
                    min={desdeCustom} max={hoy}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-[#e8e3f2] focus:outline-none focus:border-[#ffb020] text-[#5b4a8a] bg-white" />
                </div>
                {(desdeCustom || hastaCustom) && (
                  <button onClick={() => { setDesdeCustom(hoy); setHastaCustom(hoy) }}
                    className="flex items-center gap-1 text-[11px] font-bold text-[#8a80a6] hover:text-red-500 transition-colors">
                    <X size={11} />Restablecer
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Aviso de límite de consulta */}
          {!cargando && accesos.length >= LIMITE_CONSULTA && (
            <p className="text-xs font-semibold text-[#a35400] bg-[#fff3df] border border-[#ffe4b3] rounded-xl px-3 py-2">
              Se muestran los {LIMITE_CONSULTA} accesos más recientes del periodo. Acorta el rango para ver los demás.
            </p>
          )}

          {/* Resumen */}
          {!cargando && accesos.length > 0 && (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {[
                { label: 'Total', value: accesos.length, icon: <QrCode size={11} />, iconBg: 'bg-[#f4f1f9]', iconText: 'text-[#8a80a6]' },
                { label: 'Entradas', value: totalEntradas, icon: <LogIn size={11} />, iconBg: 'bg-[#fff3df]', iconText: 'text-[#c2600a]' },
                { label: 'Salidas', value: totalSalidas, icon: <LogOut size={11} />, iconBg: 'bg-violet-50', iconText: 'text-violet-600' },
              ].map(({ label, value, icon, iconBg, iconText }) => (
                <div key={label} className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3 min-w-0">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <div className={`w-6 h-6 rounded-md ${iconBg} flex items-center justify-center shrink-0`}>
                      <span className={iconText}>{icon}</span>
                    </div>
                    <p className="text-[9px] sm:text-[10px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">{label}</p>
                  </div>
                  <p className="text-xl sm:text-2xl font-black text-[#1c1630] leading-none tabular-nums">{value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Lista */}
          {cargando ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 rounded-full border-2 border-[#eee9f6] border-t-[#ffb020] animate-spin" />
            </div>
          ) : accesos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 bg-white rounded-2xl border border-[#e8e3f2]">
              <div className="w-16 h-16 rounded-2xl bg-[#faf8fd] border border-[#eee9f6] flex items-center justify-center">
                <Inbox size={26} strokeWidth={1.5} className="text-[#d3cbe6]" />
              </div>
              <p className="text-sm font-bold text-[#8a80a6]">Sin accesos {textoVacio}</p>
              <p className="text-xs text-[#b3aac8] text-center px-6">{rango === 'hoy'
                ? 'Cuando se escanee un QR de propietario en "Accesos" aparecerá aquí'
                : 'Prueba con otro periodo'}</p>
            </div>
          ) : (
            <>
              {/* Tabla — tablet y escritorio */}
              <div className="hidden sm:block bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[620px]">
                    <thead>
                      <tr className="bg-[#faf8fd] border-b border-[#efeaf7]">
                        {['Acceso', 'Placa', 'Vehículo', 'Apartamento', 'Propietario', ...(variosDias ? ['Fecha'] : []), 'Hora', 'Método', 'Registrado por'].map(h => (
                          <th key={h} className={`px-4 py-3 text-left text-xs font-bold text-[#8a80a6] uppercase tracking-wider whitespace-nowrap
                            ${h === 'Propietario' ? 'hidden lg:table-cell' : ''}
                            ${h === 'Método' ? 'hidden md:table-cell' : ''}
                            ${h === 'Registrado por' ? 'hidden xl:table-cell' : ''}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0ecf8]">
                      {visibles.map(a => <FilaAcceso key={a.id} a={a} mostrarFecha={variosDias} />)}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tarjetas compactas — móvil */}
              <div className="sm:hidden space-y-2">
                {variosDias
                  ? diasVisibles.map(dia => (
                    <div key={dia} className="space-y-2">
                      <CabeceraDia fecha={dia} total={grupos[dia].length} esHoy={dia === hoy} />
                      {grupos[dia].map(a => <TarjetaAccesoMobile key={a.id} a={a} />)}
                    </div>
                  ))
                  : visibles.map(a => <TarjetaAccesoMobile key={a.id} a={a} />)}
              </div>

              {accesos.length > visibleN && (
                <button onClick={() => setVisibleN(n => n + POR_PAGINA)}
                  className="w-full py-3 rounded-xl border border-[#e8e3f2] bg-white text-sm font-bold text-[#5b4a8a] hover:bg-[#faf8fd] active:scale-[0.99] transition-all">
                  Mostrar más ({accesos.length - visibleN} restantes)
                </button>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}