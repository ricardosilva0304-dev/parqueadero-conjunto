'use client'
import { useEffect, useRef, useState } from 'react'
import { Printer, Search, Info } from 'lucide-react'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { IMPRESION_POR_DEFECTO, type ConfigImpresion } from '@/lib/config'
import { obtenerImpresoras } from '@/lib/qztray'
import ThermalPrintButton from '@/components/thermal-print-button'
import { guardarImpresion } from '../actions'
import { Tarjeta, Campo, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from '../ui'

export default function SeccionImpresion() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [i, setI] = useState<ConfigImpresion>(IMPRESION_POR_DEFECTO)
  const { cargando, mensaje, ejecutar } = useGuardado()
  const [impresoras, setImpresoras] = useState<string[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [errorBuscar, setErrorBuscar] = useState('')

  useEffect(() => { if (cargada && !iniciado.current) { iniciado.current = true; setI(cfg.impresion) } }, [cargada, cfg])

  const detectar = async () => {
    setBuscando(true); setErrorBuscar('')
    try { setImpresoras(await obtenerImpresoras()) }
    catch { setErrorBuscar('No se pudo conectar con QZ Tray. Verifica que esté instalado y abierto en este computador.') }
    setBuscando(false)
  }

  const ahora = new Date().toISOString()
  const muestra = { placa: 'PRUEBA', tipo_vehiculo: 'carro', visita_a: 'T5 Apto 101', fecha_entrada: new Date(Date.now() - 3.2 * 3600 * 1000).toISOString(), fecha_salida: ahora, numero_recibo: 0, total: 0 }

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_22rem] gap-4 items-start">
      <Tarjeta titulo="Impresión de recibos" icono={Printer}
        descripcion="La impresión directa funciona con QZ Tray instalado en el computador de la portería. Si no está disponible, se usa la impresión del navegador.">
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Campo etiqueta="Ancho del papel">
              <div role="tablist" aria-label="Ancho" className="grid grid-cols-2 gap-0.5 bg-surface-2 border border-line rounded-xl p-1">
                {([80, 58] as const).map(a => (
                  <button key={a} role="tab" aria-selected={i.ancho_mm === a} onClick={() => setI({ ...i, ancho_mm: a })}
                    className={`py-2.5 rounded-lg text-sm font-bold transition-all ${i.ancho_mm === a ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}>{a} mm</button>
                ))}
              </div>
            </Campo>
            <Campo etiqueta="Copias por recibo">
              <select className={inputCls} value={i.copias} onChange={e => setI({ ...i, copias: Number(e.target.value) })}>{[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select>
            </Campo>
          </div>

          <Interruptor activo={i.auto_imprimir_salida} onChange={v => setI({ ...i, auto_imprimir_salida: v })}
            titulo="Imprimir al registrar la salida" descripcion="El recibo sale solo apenas se confirma la salida del vehículo (si hay impresora conectada)." />

          <div>
            <Campo etiqueta="Nombre de la impresora" ayuda="Déjalo vacío para que se detecte sola. Debe escribirse igual que en el computador.">
              <input className={inputCls} value={i.impresora} onChange={e => setI({ ...i, impresora: e.target.value })} placeholder="Detectar automáticamente" maxLength={120} />
            </Campo>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <BotonSecundario onClick={detectar} disabled={buscando}><Search size={14} /> {buscando ? 'Buscando…' : 'Detectar impresoras'}</BotonSecundario>
              {impresoras?.map(n => (
                <button key={n} type="button" onClick={() => setI({ ...i, impresora: n })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${i.impresora === n ? 'bg-tint-amber border-brand text-ink' : 'border-line text-ink-2 hover:bg-surface-2'}`}>{n}</button>
              ))}
            </div>
            {impresoras && impresoras.length === 0 && <p className="mt-2 text-xs text-muted-ink">QZ Tray no encontró impresoras.</p>}
            {errorBuscar && <p role="alert" className="mt-2 text-xs font-bold text-red-500">{errorBuscar}</p>}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-surface-2 border border-line-soft p-3">
            <Info size={14} className="text-muted-ink shrink-0 mt-0.5" />
            <p className="text-xs text-muted-ink leading-snug">Esta configuración es general. Si la portería y otro equipo usan impresoras con nombres distintos, deja el nombre vacío para que cada equipo detecte la suya.</p>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <BotonGuardar cargando={cargando} onClick={() => ejecutar(() => guardarImpresion(i))} />
            <MensajeEstado mensaje={mensaje} />
          </div>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Prueba de impresión" descripcion="Imprime un recibo de ejemplo con lo que ya está guardado.">
        <ThermalPrintButton datos={muestra as any} />
        <p className="mt-3 text-[11px] text-muted-ink">Guarda los cambios antes de probar.</p>
      </Tarjeta>
    </div>
  )
}
