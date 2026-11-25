'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Wallet, Calculator } from 'lucide-react'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { calcularCobro, textoGracia, type ParametrosCobro } from '@/lib/config'
import { guardarTarifasCompletas } from '../actions'
import { Tarjeta, Campo, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar } from '../ui'

const pesos = (n: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
const entero = (t: string) => (t.trim() === '' ? NaN : Number(t.replace(/[^\d]/g, '')))

export default function SeccionTarifas() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [f, setF] = useState({ carro: '5000', moto: '2000', gracia: '2', intervalo: '12', tope: '', redondeo: '0', electricas: false })
  const { cargando, mensaje, ejecutar } = useGuardado()

  useEffect(() => {
    if (!cargada || iniciado.current) return
    iniciado.current = true
    setF({
      carro: String(cfg.tarifa_carro), moto: String(cfg.tarifa_moto), gracia: String(cfg.horas_gracia), intervalo: String(cfg.intervalo_cobro),
      tope: cfg.tope_diario ? String(cfg.tope_diario) : '', redondeo: String(cfg.redondeo), electricas: cfg.electricas_gratis,
    })
  }, [cargada, cfg])

  // Parámetros "en borrador" (lo que se está escribiendo): alimentan el simulador sin guardar
  const borrador: ParametrosCobro = useMemo(() => ({
    tarifa_carro: entero(f.carro) || 0, tarifa_moto: entero(f.moto) || 0,
    horas_gracia: Number.isFinite(entero(f.gracia)) ? entero(f.gracia) : 0,
    intervalo_cobro: Math.max(1, entero(f.intervalo) || 1),
    tope_diario: entero(f.tope) > 0 ? entero(f.tope) : null,
    redondeo: entero(f.redondeo) || 0, electricas_gratis: f.electricas,
  }), [f])

  const [sim, setSim] = useState({ tipo: 'carro' as 'carro' | 'moto' | 'electrica', h: '5', m: '30' })
  const minsSim = (entero(sim.h) || 0) * 60 + (entero(sim.m) || 0)
  const entrada = new Date(Date.now() - minsSim * 60000).toISOString()
  const placaSim = sim.tipo === 'electrica' ? 'ELECTRICA' : 'ABC123'
  const res = calcularCobro(borrador, entrada, sim.tipo === 'electrica' ? 'moto' : sim.tipo, placaSim)

  const guardar = () => ejecutar(() => guardarTarifasCompletas({
    tarifa_carro: entero(f.carro), tarifa_moto: entero(f.moto), horas_gracia: entero(f.gracia), intervalo_cobro: entero(f.intervalo),
    tope_diario: Number.isFinite(entero(f.tope)) ? entero(f.tope) : null, redondeo: entero(f.redondeo) || 0, electricas_gratis: f.electricas,
  }))

  const ejemplos = [60, 120, 121, 360, 720, 780, 1440, 1500]
  const nombreDur = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`)
  const explicacion = res.exento ? 'Vehículo eléctrico: no se cobra.'
    : res.total === 0 ? `Dentro de ${textoGracia(borrador.horas_gracia)} gratuitas: no se cobra.`
      : `${res.bloques} bloque${res.bloques === 1 ? '' : 's'} de ${borrador.intervalo_cobro} h × ${pesos(res.tarifa)}${res.conTope ? ' · se aplicó el tope diario' : ''}${borrador.redondeo > 1 ? ` · redondeado a ${pesos(borrador.redondeo)}` : ''}`

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_24rem] gap-4 items-start">
      <Tarjeta titulo="Tarifas y reglas de cobro" descripcion="Cambian al instante para todos. Los vehículos que ya están adentro se cobran con las reglas nuevas." icono={Wallet}>
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Campo etiqueta="Tarifa carro (por bloque)"><input className={inputCls} inputMode="numeric" value={f.carro} onChange={e => setF({ ...f, carro: e.target.value })} /></Campo>
            <Campo etiqueta="Tarifa moto (por bloque)"><input className={inputCls} inputMode="numeric" value={f.moto} onChange={e => setF({ ...f, moto: e.target.value })} /></Campo>
            <Campo etiqueta="Horas gratis" ayuda="Tiempo sin cobro al entrar. 0 = se cobra desde el primer minuto."><input className={inputCls} inputMode="numeric" value={f.gracia} onChange={e => setF({ ...f, gracia: e.target.value })} /></Campo>
            <Campo etiqueta="Duración del bloque (horas)" ayuda="Pasada la gracia se cobra un bloque por cada tanda de estas horas o fracción."><input className={inputCls} inputMode="numeric" value={f.intervalo} onChange={e => setF({ ...f, intervalo: e.target.value })} /></Campo>
            <Campo etiqueta="Tope por día (opcional)" ayuda="Lo máximo que se cobra por cada 24 h. Vacío = sin tope."><input className={inputCls} inputMode="numeric" placeholder="Sin tope" value={f.tope} onChange={e => setF({ ...f, tope: e.target.value })} /></Campo>
            <Campo etiqueta="Redondear el total a" ayuda="Útil para no manejar monedas de 50 o 100.">
              <select className={inputCls} value={f.redondeo} onChange={e => setF({ ...f, redondeo: e.target.value })}>
                <option value="0">No redondear</option><option value="100">$100</option><option value="500">$500</option><option value="1000">$1.000</option>
              </select>
            </Campo>
          </div>
          <Interruptor activo={f.electricas} onChange={v => setF({ ...f, electricas: v })} titulo="Eléctricas gratis" descripcion="Los vehículos eléctricos (placa «ELECTRICA») no pagan." />
          <div className="flex items-center gap-4 flex-wrap">
            <BotonGuardar cargando={cargando} onClick={guardar} />
            <MensajeEstado mensaje={mensaje} />
          </div>
        </div>
      </Tarjeta>

      <div className="space-y-4 xl:sticky xl:top-4">
        <Tarjeta titulo="Simulador" descripcion="Prueba cuánto pagaría un vehículo con lo que estás escribiendo (sin guardar)." icono={Calculator}>
          <div className="space-y-3">
            <div role="tablist" aria-label="Tipo" className="grid grid-cols-3 gap-0.5 bg-surface-2 border border-line rounded-xl p-1">
              {([['carro', 'Carro'], ['moto', 'Moto'], ['electrica', 'Eléctrica']] as const).map(([v, l]) => (
                <button key={v} role="tab" aria-selected={sim.tipo === v} onClick={() => setSim({ ...sim, tipo: v })}
                  className={`py-2 rounded-lg text-xs font-bold transition-all ${sim.tipo === v ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}>{l}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Horas"><input className={inputCls} inputMode="numeric" value={sim.h} onChange={e => setSim({ ...sim, h: e.target.value })} /></Campo>
              <Campo etiqueta="Minutos"><input className={inputCls} inputMode="numeric" value={sim.m} onChange={e => setSim({ ...sim, m: e.target.value })} /></Campo>
            </div>
            <div className="rounded-2xl border border-tint-amber-line bg-tint-amber p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ember">Pagaría</p>
              <p className="mt-1 text-4xl font-black text-ink tabular-nums leading-none">{pesos(res.total)}</p>
              <p className="mt-2 text-xs text-ink-2 leading-snug">{explicacion}</p>
            </div>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Ejemplos">
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="text-[10px] uppercase tracking-wider text-muted-ink text-left"><th className="pb-2 font-extrabold">Tiempo</th><th className="pb-2 font-extrabold text-right">Carro</th><th className="pb-2 font-extrabold text-right">Moto</th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {ejemplos.map(m => {
                  const e = new Date(Date.now() - m * 60000).toISOString()
                  return (
                    <tr key={m}>
                      <td className="py-2 font-semibold text-ink-2">{nombreDur(m)}</td>
                      <td className="py-2 text-right font-black text-ink">{pesos(calcularCobro(borrador, e, 'carro', 'ABC123').total)}</td>
                      <td className="py-2 text-right font-black text-ink">{pesos(calcularCobro(borrador, e, 'moto', 'ABC12D').total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      </div>
    </div>
  )
}
