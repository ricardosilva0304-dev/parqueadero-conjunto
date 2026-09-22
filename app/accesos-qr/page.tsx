'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import { createClient } from '@/lib/supabase/client'
import { getHistorialAccesosQR } from '@/app/acceso-qr/actions'
import { VehiculoIcon } from '@/components/vehiculo-icon'
import { fmtCol } from '@/lib/utils'
import {
  LogIn, LogOut, Building2, Camera, Keyboard,
  Search, RefreshCw, Inbox
} from 'lucide-react'

function fmt(iso: string) {
  return fmtCol(iso, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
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

export default function AccesosQRPage() {
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [cargando, setCargando] = useState(true)
  const [isPending, startTransition] = useTransition()
  const [torre, setTorre] = useState('')
  const [tipoAcceso, setTipoAcceso] = useState<'todos' | 'entrada' | 'salida'>('todos')
  const [placa, setPlaca] = useState('')

  const cargar = useCallback(() => {
    startTransition(async () => {
      try {
        const data = await getHistorialAccesosQR({
          torre: torre.trim() || undefined,
          tipo_acceso: tipoAcceso,
          placa: placa.trim() || undefined,
        })
        setAccesos(data as Acceso[])
      } catch { }
      setCargando(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [torre, tipoAcceso, placa])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    const supabase = createClient()
    const ch = supabase.channel('accesos_qr_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accesos_qr' }, cargar)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [cargar])

  return (
    <div className="min-h-dvh bg-[#f0f2f5]">
      <Sidebar />
      <div className="flex flex-col min-h-dvh lg:ml-60">
        <TopBar titulo="Accesos QR" />

        <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 fade-in">
          {/* Cabecera */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Accesos QR</h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Entradas y salidas de propietarios</p>
            </div>
            <button onClick={cargar} className="p-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-white transition-colors">
              <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Filtros */}
          <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4 flex flex-wrap gap-2 items-center">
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
            <div className="flex gap-1.5">
              {(['todos', 'entrada', 'salida'] as const).map(t => (
                <button key={t} onClick={() => setTipoAcceso(t)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-bold capitalize transition-colors
                    ${tipoAcceso === t ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Lista */}
          {cargando ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 rounded-full border-2 border-gray-200 border-t-gray-700 animate-spin" />
            </div>
          ) : accesos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                <Inbox size={26} strokeWidth={1.5} className="text-gray-200" />
              </div>
              <p className="text-sm font-semibold text-gray-400">Sin accesos registrados todavía</p>
              <p className="text-xs text-gray-300">Aparecerán aquí cuando se escanee un QR de propietario en "Accesos"</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
              {accesos.map(a => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3.5">
                  <VehiculoIcon tipo={a.tipo_vehiculo} size="md" />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-gray-900 text-sm truncate">
                        Torre {a.apartamento_torre || '—'} · Apto {a.apartamento_numero || '—'}
                      </p>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold
                        ${a.tipo_acceso === 'entrada' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                        {a.tipo_acceso === 'entrada' ? <LogIn size={10} /> : <LogOut size={10} />}
                        {a.tipo_acceso === 'entrada' ? 'Entró' : 'Salió'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5 truncate">
                      {a.placa || 'Sin placa'} · {a.titular_o_arrendatario || '—'} · {a.vigilante_nombre}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-gray-600">{fmt(a.fecha_acceso)}</p>
                    <span className="inline-flex items-center gap-1 text-[10px] text-gray-300 font-medium mt-0.5">
                      {a.metodo === 'camara' ? <Camera size={10} /> : <Keyboard size={10} />}
                      {a.metodo === 'camara' ? 'QR' : 'Manual'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
