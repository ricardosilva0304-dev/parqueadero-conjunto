'use client'
import { useEffect, useRef, useState } from 'react'
import { Building2, ImagePlus, Trash2 } from 'lucide-react'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { guardarConjunto } from '../actions'
import { Tarjeta, Campo, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from '../ui'

/** Reduce la imagen elegida a un tamaño pequeño (cabe en la base de datos y se imprime bien) */
async function reducirLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la imagen.')); i.src = url
    })
    for (const [ancho, formato, calidad] of [[240, 'image/png', 1], [200, 'image/png', 1], [200, 'image/jpeg', 0.85], [140, 'image/jpeg', 0.8]] as const) {
      const escala = Math.min(1, ancho / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * escala)); c.height = Math.max(1, Math.round(img.height * escala))
      const g = c.getContext('2d')!
      if (formato === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height) }
      g.drawImage(img, 0, 0, c.width, c.height)
      const data = c.toDataURL(formato, calidad)
      if (data.length <= 85_000) return data
    }
    throw new Error('La imagen es demasiado compleja. Prueba con un logo más sencillo.')
  } finally { URL.revokeObjectURL(url) }
}

export default function SeccionConjunto() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [f, setF] = useState({ nombre_condominio: '', nombre_linea2: '', nit: '', direccion: '', telefono: '', email_contacto: '', mensaje_recibo: '' })
  const [logo, setLogo] = useState<string | null>(null)
  const [errorLogo, setErrorLogo] = useState('')
  const { cargando, mensaje, ejecutar } = useGuardado()

  useEffect(() => {
    if (!cargada || iniciado.current) return
    iniciado.current = true
    setF({
      nombre_condominio: cfg.nombre_condominio ?? '', nombre_linea2: cfg.nombre_linea2 ?? '', nit: cfg.nit ?? '',
      direccion: cfg.direccion ?? '', telefono: cfg.telefono ?? '', email_contacto: cfg.email_contacto ?? '', mensaje_recibo: cfg.mensaje_recibo ?? '',
    })
    setLogo(cfg.logo_data)
  }, [cargada, cfg])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(p => ({ ...p, [k]: e.target.value }))

  const elegirLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setErrorLogo('')
    try { setLogo(await reducirLogo(file)) } catch (err: any) { setErrorLogo(err.message) }
  }

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_21rem] gap-4 items-start">
      <Tarjeta titulo="Conjunto y recibo" descripcion="Estos datos salen impresos en el recibo y en la pantalla de salida." icono={Building2}>
        <form onSubmit={e => { e.preventDefault(); ejecutar(() => guardarConjunto({ ...f, logo_data: logo })) }} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Campo etiqueta="Nombre (línea 1)"><input className={inputCls} value={f.nombre_condominio} onChange={set('nombre_condominio')} placeholder="Agrupación Residencial" maxLength={80} /></Campo>
            <Campo etiqueta="Nombre (línea 2)"><input className={inputCls} value={f.nombre_linea2} onChange={set('nombre_linea2')} placeholder="El Parque de las Flores" maxLength={80} /></Campo>
            <Campo etiqueta="NIT"><input className={inputCls} value={f.nit} onChange={set('nit')} placeholder="832.011.421-3" maxLength={40} /></Campo>
            <Campo etiqueta="Teléfono"><input className={inputCls} value={f.telefono} onChange={set('telefono')} placeholder="300 000 0000" maxLength={40} inputMode="tel" /></Campo>
            <Campo etiqueta="Dirección" className="sm:col-span-2"><input className={inputCls} value={f.direccion} onChange={set('direccion')} placeholder="Diagonal 9 # 4B-90, Soacha" maxLength={120} /></Campo>
            <Campo etiqueta="Correo de contacto" className="sm:col-span-2"><input className={inputCls} type="email" value={f.email_contacto} onChange={set('email_contacto')} placeholder="administracion@correo.com" maxLength={120} /></Campo>
            <Campo etiqueta="Mensaje al pie del recibo" ayuda="Si lo dejas vacío se imprime «Gracias por su visita».  Máximo 200 caracteres." className="sm:col-span-2">
              <textarea className={`${inputCls} resize-none`} rows={2} value={f.mensaje_recibo} onChange={set('mensaje_recibo')} maxLength={200} placeholder="Gracias por su visita. Conserve este recibo." />
            </Campo>
          </div>

          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-1.5">Logo del recibo</p>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-20 h-20 rounded-2xl border border-dashed border-line bg-surface-2 flex items-center justify-center overflow-hidden">
                {logo ? <img src={logo} alt="Logo" className="max-w-full max-h-full object-contain" /> : <ImagePlus size={22} className="text-faint" />}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="h-11 px-4 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors flex items-center gap-2 cursor-pointer">
                  <ImagePlus size={15} /> {logo ? 'Cambiar logo' : 'Subir logo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={elegirLogo} />
                </label>
                {logo && <BotonSecundario peligro onClick={() => setLogo(null)}><Trash2 size={14} /> Quitar</BotonSecundario>}
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-ink">Se reduce solo a un tamaño pequeño. Sale en el recibo del navegador; la impresora térmica imprime solo texto.</p>
            {errorLogo && <p role="alert" className="mt-1.5 text-xs font-bold text-red-500">{errorLogo}</p>}
          </div>

          <div className="flex items-center gap-4 flex-wrap pt-1">
            <BotonGuardar tipo="submit" cargando={cargando} />
            <MensajeEstado mensaje={mensaje} />
          </div>
        </form>
      </Tarjeta>

      {/* Vista previa del recibo */}
      <div className="xl:sticky xl:top-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2 px-1">Vista previa del recibo</p>
        <div className="mx-auto w-[18.5rem] max-w-full rounded-lg bg-white text-black shadow-xl border border-black/10 px-4 py-5 font-mono text-[11px] leading-relaxed">
          {logo && <img src={logo} alt="" className="mx-auto mb-2 max-h-16 object-contain" />}
          <div className="text-center">
            <p className="font-bold uppercase text-[11px]">{f.nombre_condominio || 'Agrupación Residencial'}</p>
            {(f.nombre_linea2 || !f.nombre_condominio) && <p className="font-bold uppercase text-[12px]">{f.nombre_linea2 || 'El Parque de las Flores'}</p>}
            {f.nit && <p className="text-[10px]">NIT {f.nit}</p>}
            {f.direccion && <p className="text-[10px]">{f.direccion}</p>}
            {f.email_contacto && <p className="text-[10px] break-all">{f.email_contacto}</p>}
            {f.telefono && <p className="text-[10px]">Tel. {f.telefono}</p>}
          </div>
          <hr className="border-t border-dashed border-black my-2" />
          <p className="text-center font-bold tracking-widest text-[10px] uppercase">Recibo de parqueadero</p>
          <hr className="border-t border-dashed border-black my-2" />
          <div className="border-2 border-black text-center py-1.5 my-2"><span className="text-[9px] tracking-widest opacity-60 block">PLACA VEHÍCULO</span><span className="text-2xl font-black tracking-[0.2em]">ABC123</span></div>
          <div className="flex justify-between"><b>Tipo:</b><span>Carro</span></div>
          <div className="flex justify-between"><b>Entrada:</b><span>08:27 p. m.</span></div>
          <hr className="border-t-2 border-black my-2" />
          <p className="text-center text-[9px] tracking-widest">TOTAL A PAGAR</p>
          <p className="text-center text-3xl font-black leading-none">$5.000</p>
          <hr className="border-t border-dashed border-black my-2" />
          <p className="text-center text-[10px] text-neutral-600">{f.mensaje_recibo || '¡Gracias por su visita! Conserve este recibo.'}</p>
        </div>
      </div>
    </div>
  )
}
