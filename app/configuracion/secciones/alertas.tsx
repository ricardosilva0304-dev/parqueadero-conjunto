'use client'
import { useEffect, useRef, useState } from 'react'
import { BellRing, Clock, Wallet, Car } from 'lucide-react'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { ALERTAS_POR_DEFECTO, type ReglasAlertas } from '@/lib/config'
import { guardarAlertas } from '../actions'
import { Tarjeta, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar } from '../ui'

function Regla({ icono: Icono, titulo, desc, activa, onActiva, children }: {
  icono: any; titulo: string; desc: string; activa: boolean; onActiva: (v: boolean) => void; children: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-tint-amber text-ember flex items-center justify-center shrink-0"><Icono size={18} aria-hidden /></span>
        <div className="min-w-0"><p className="font-black text-ink">{titulo}</p><p className="text-xs text-muted-ink mt-0.5 leading-snug">{desc}</p></div>
      </div>
      <Interruptor activo={activa} onChange={onActiva} titulo={activa ? 'Activada' : 'Desactivada'} />
      <div className={activa ? '' : 'opacity-50 pointer-events-none'}>{children}</div>
    </div>
  )
}

export default function SeccionAlertas() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [r, setR] = useState<ReglasAlertas>(ALERTAS_POR_DEFECTO)
  const { cargando, mensaje, ejecutar } = useGuardado()
  useEffect(() => { if (cargada && !iniciado.current) { iniciado.current = true; setR(cfg.alertas) } }, [cargada, cfg])

  const num = (v: string, min: number, max: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Alertas del sistema" icono={BellRing}
        descripcion="Aparecen en el panel de Avisos (la campana del menú) y suenan en los equipos mientras la condición se cumpla. Cada vigilante puede elegir qué alertas ver en su propia configuración.">
        <div className="grid lg:grid-cols-3 gap-4">
          <Regla icono={Clock} titulo="Vehículo mucho tiempo adentro" desc="Avisa cuando un visitante lleva más horas de las normales dentro del parqueadero."
            activa={r.tiempo_prolongado.activa} onActiva={v => setR({ ...r, tiempo_prolongado: { ...r.tiempo_prolongado, activa: v } })}>
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-1.5">Después de (horas)</label>
            <input className={inputCls} inputMode="numeric" value={r.tiempo_prolongado.horas} onChange={e => setR({ ...r, tiempo_prolongado: { ...r.tiempo_prolongado, horas: num(e.target.value, 1, 240, 12) } })} />
          </Regla>
          <Regla icono={Wallet} titulo="Pagos pendientes atrasados" desc="Avisa cuando hay cuentas por cobrar con muchos días sin pagarse."
            activa={r.pago_atrasado.activa} onActiva={v => setR({ ...r, pago_atrasado: { ...r.pago_atrasado, activa: v } })}>
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-1.5">Después de (días)</label>
            <input className={inputCls} inputMode="numeric" value={r.pago_atrasado.dias} onChange={e => setR({ ...r, pago_atrasado: { ...r.pago_atrasado, dias: num(e.target.value, 1, 365, 7) } })} />
          </Regla>
          <Regla icono={Car} titulo="Parqueadero casi lleno" desc="Avisa al acercarse al límite de cupos. Los cupos se definen en la sección Capacidad."
            activa={r.capacidad.activa} onActiva={v => setR({ ...r, capacidad: { ...r.capacidad, activa: v } })}>
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-1.5">Al llegar al (%)</label>
            <input className={inputCls} inputMode="numeric" value={r.capacidad.porcentaje} onChange={e => setR({ ...r, capacidad: { ...r.capacidad, porcentaje: num(e.target.value, 1, 100, 90) } })} />
          </Regla>
        </div>
        <div className="mt-6 flex items-center gap-3 flex-wrap">
          <BotonGuardar cargando={cargando} onClick={() => ejecutar(() => guardarAlertas(r))} />
          <MensajeEstado mensaje={mensaje} />
        </div>
      </Tarjeta>
    </div>
  )
}
