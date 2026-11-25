'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Gauge, Car, Bike } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { guardarCapacidad } from '../actions'
import { Tarjeta, Campo, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar } from '../ui'

export default function SeccionCapacidad() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const supabase = useMemo(() => createClient(), [])
  const iniciado = useRef(false)
  const [carros, setCarros] = useState(''); const [motos, setMotos] = useState('')
  const [bloquear, setBloquear] = useState(false)
  const [adentro, setAdentro] = useState({ carro: 0, moto: 0 })
  const { cargando, mensaje, ejecutar } = useGuardado()

  useEffect(() => {
    if (!cargada || iniciado.current) return
    iniciado.current = true
    setCarros(cfg.capacidad.cupos_carros === null ? '' : String(cfg.capacidad.cupos_carros))
    setMotos(cfg.capacidad.cupos_motos === null ? '' : String(cfg.capacidad.cupos_motos))
    setBloquear(cfg.capacidad.bloquear)
  }, [cargada, cfg])

  useEffect(() => {
    supabase.from('registros').select('tipo_vehiculo').eq('estado_registro', 'activo').then(({ data }) => {
      const d = data ?? []
      setAdentro({ carro: d.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length, moto: d.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length })
    })
  }, [supabase])

  const n = (t: string) => (t.trim() === '' ? null : Math.max(0, Math.round(Number(t.replace(/[^\d]/g, '')) || 0)))
  const Medidor = ({ icono: Icono, nombre, cupo, dentro }: { icono: any; nombre: string; cupo: number | null; dentro: number }) => {
    const pct = cupo ? Math.min(100, Math.round((dentro / cupo) * 100)) : 0
    return (
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-black text-ink"><Icono size={16} className="text-ember" /> {nombre}</p>
          <p className="text-sm font-black tabular-nums text-ink">{dentro}{cupo ? ` / ${cupo}` : ''}</p>
        </div>
        <div className="mt-3 h-2 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
          <span className={`block h-full rounded-full ${pct >= 100 ? 'bg-red-500' : pct >= 90 ? 'bg-amber-500' : 'bg-gradient-to-r from-brand to-brand-2'}`} style={{ width: cupo ? `${pct}%` : '0%' }} />
        </div>
        <p className="mt-2 text-[11px] text-muted-ink">{cupo ? `${pct}% ocupado ahora` : 'Sin límite definido'}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Cupos para visitantes" icono={Gauge} descripcion="Cuántos vehículos de visitantes caben a la vez. Se muestra en Accesos y avisa antes de llenarse (según la regla de Alertas).">
        <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
          <Campo etiqueta="Cupos de carros" ayuda="Vacío = sin límite."><input className={inputCls} inputMode="numeric" value={carros} onChange={e => setCarros(e.target.value)} placeholder="Sin límite" /></Campo>
          <Campo etiqueta="Cupos de motos" ayuda="Vacío = sin límite."><input className={inputCls} inputMode="numeric" value={motos} onChange={e => setMotos(e.target.value)} placeholder="Sin límite" /></Campo>
        </div>
        <div className="mt-4 max-w-xl">
          <Interruptor activo={bloquear} onChange={setBloquear} titulo="Bloquear entradas al llenarse" descripcion="Si está activado, no se puede registrar otra entrada cuando no hay cupos. Si no, solo se muestra una advertencia." />
        </div>
        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <BotonGuardar cargando={cargando} onClick={() => ejecutar(() => guardarCapacidad({ cupos_carros: n(carros), cupos_motos: n(motos), bloquear }))} />
          <MensajeEstado mensaje={mensaje} />
        </div>
      </Tarjeta>
      <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
        <Medidor icono={Car} nombre="Carros adentro" cupo={n(carros)} dentro={adentro.carro} />
        <Medidor icono={Bike} nombre="Motos adentro" cupo={n(motos)} dentro={adentro.moto} />
      </div>
    </div>
  )
}
