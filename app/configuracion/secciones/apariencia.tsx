'use client'
import { useState } from 'react'
import { Palette, Sun, Moon, Clock, Check } from 'lucide-react'
import { useConfig } from '@/lib/config-store'
import { PRESETS_MARCA, aplicarMarca, presetDe } from '@/lib/brand'
import { aplicarTema, resolverOscuro, guardarModo, hhmmAMinutos, HORARIO_POR_DEFECTO, minutosATexto12h, type ModoTema } from '@/lib/theme'
import { guardarMarca, guardarModoTema, guardarTema } from '../actions'
import { Tarjeta, Campo, inputCls, useGuardado, MensajeEstado, BotonGuardar } from '../ui'

export default function SeccionApariencia() {
  const cfg = useConfig()
  const [marca, setMarca] = useState<string | null>(null)
  const [errorMarca, setErrorMarca] = useState('')
  const [guardandoModo, setGuardandoModo] = useState(false)
  const [errorModo, setErrorModo] = useState('')
  const horario = useGuardado()

  const marcaActual = marca ?? cfg.color_marca
  const modo: ModoTema = cfg.tema_modo
  const oscuroDesde = hhmmAMinutos(cfg.tema_oscuro_desde, HORARIO_POR_DEFECTO.oscuroDesde)
  const claroDesde = hhmmAMinutos(cfg.tema_claro_desde, HORARIO_POR_DEFECTO.claroDesde)

  const elegirMarca = async (clave: string) => {
    if (clave === marcaActual) return
    const anterior = marcaActual
    setErrorMarca(''); setMarca(clave); aplicarMarca(clave) // vista previa inmediata
    const r = await guardarMarca(clave)
    if (r.error) { setErrorMarca(r.error); setMarca(anterior); aplicarMarca(anterior) }
  }

  const elegirModo = async (nuevo: ModoTema) => {
    if (nuevo === modo || guardandoModo) return
    setGuardandoModo(true); setErrorModo('')
    guardarModo(nuevo); aplicarTema(resolverOscuro(nuevo, { oscuroDesde, claroDesde }))
    const r = await guardarModoTema(nuevo)
    if (r.error) { setErrorModo(r.error); guardarModo(modo); aplicarTema(resolverOscuro(modo, { oscuroDesde, claroDesde })) }
    setGuardandoModo(false)
  }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Color de la aplicación" icono={Palette} descripcion="Cambia botones, destacados e indicadores en toda la aplicación y para todos los usuarios, en tiempo real.">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3" role="radiogroup" aria-label="Color de marca">
          {PRESETS_MARCA.map(p => {
            const activo = p.clave === marcaActual
            return (
              <button key={p.clave} role="radio" aria-checked={activo} onClick={() => elegirMarca(p.clave)}
                className={`relative rounded-2xl border p-3 text-left transition-all ${activo ? 'border-brand ring-2 ring-brand/30 bg-tint-amber' : 'border-line bg-surface hover:border-line hover:bg-surface-2'}`}>
                <span className="block h-12 rounded-xl" style={{ background: `linear-gradient(135deg, ${p.brand}, ${p.brand2})` }} aria-hidden />
                <span className="mt-2 flex items-center justify-between text-sm font-bold text-ink">{p.nombre}{activo && <Check size={15} className="text-ember" />}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex items-center gap-3 flex-wrap">
          <span className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black">Así se ve un botón</span>
          <span className="px-3 py-2 rounded-lg bg-tint-amber text-ember text-xs font-bold">Así se ve un destacado</span>
          <span className="text-xs text-muted-ink">Color actual: {presetDe(marcaActual).nombre}</span>
        </div>
        {errorMarca && <p role="alert" className="mt-2 text-xs font-bold text-red-500">{errorMarca}</p>}
      </Tarjeta>

      <Tarjeta titulo="Tema claro u oscuro" icono={Moon} descripcion="Vale para todos los usuarios. Cada vigilante puede fijar el suyo en su propia configuración.">
        <div role="radiogroup" aria-label="Modo del tema" className="grid grid-cols-3 gap-2 max-w-lg">
          {([{ v: 'auto', t: 'Automático', I: Clock }, { v: 'claro', t: 'Siempre claro', I: Sun }, { v: 'oscuro', t: 'Siempre oscuro', I: Moon }] as const).map(({ v, t, I }) => {
            const activo = modo === v
            return (
              <button key={v} role="radio" aria-checked={activo} disabled={guardandoModo} onClick={() => elegirModo(v)}
                className={`flex flex-col items-center justify-center gap-1.5 px-2 py-3.5 rounded-xl border text-xs font-bold text-center transition-all disabled:opacity-60
                  ${activo ? 'border-brand bg-tint-amber text-ink ring-2 ring-brand/25' : 'border-line bg-surface-2 text-muted-ink hover:text-ink hover:bg-surface-3'}`}>
                <I size={18} className={activo ? 'text-ember' : ''} aria-hidden /> {t}
              </button>
            )
          })}
        </div>
        {errorModo && <p role="alert" className="mt-2 text-xs font-bold text-red-500">{errorModo}</p>}

        {modo === 'auto' ? (
          <form className="mt-5 max-w-lg" onSubmit={e => { e.preventDefault(); const fd = new FormData(e.currentTarget); horario.ejecutar(() => guardarTema(fd), 'Horario guardado') }}>
            <p className="text-xs text-muted-ink mb-3">Hoy el tema oscuro empieza a las <b className="text-ink">{minutosATexto12h(oscuroDesde)}</b> y el claro a las <b className="text-ink">{minutosATexto12h(claroDesde)}</b> (hora de Colombia).</p>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Oscuro desde"><input type="time" name="tema_oscuro_desde" defaultValue={cfg.tema_oscuro_desde?.slice(0, 5) ?? '18:00'} className={inputCls} required /></Campo>
              <Campo etiqueta="Claro desde"><input type="time" name="tema_claro_desde" defaultValue={cfg.tema_claro_desde?.slice(0, 5) ?? '06:00'} className={inputCls} required /></Campo>
            </div>
            <div className="mt-4 flex items-center gap-3 flex-wrap"><BotonGuardar tipo="submit" cargando={horario.cargando} texto="Guardar horario" /><MensajeEstado mensaje={horario.mensaje} /></div>
          </form>
        ) : (
          <p className="mt-4 text-xs text-muted-ink">La aplicación se muestra siempre en tema <b className="text-ink">{modo}</b>. Elige «Automático» para volver al horario de día y noche.</p>
        )}
      </Tarjeta>
    </div>
  )
}
