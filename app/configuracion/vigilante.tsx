'use client'
// Configuración del vigilante: preferencias de ESTE dispositivo. Como los tres vigilantes
// comparten el mismo usuario, nada se guarda "por persona": se guarda en el equipo.

import { useEffect, useMemo, useState } from 'react'
import {
  Settings, Palette, Zap, Volume2, LifeBuoy, Sun, Moon, Clock, Plus, X, Play, Phone, Mail, Send, ChevronDown,
  Star, Type, Eye, MousePointerClick, Wind,
} from 'lucide-react'
import { Sidebar } from '@/components/sidebar'
import { createClient } from '@/lib/supabase/client'
import { getVigilantesQR } from '@/app/acceso-qr/actions'
import { useConfig } from '@/lib/config-store'
import { usePrefs, guardarPrefs, MOTIVOS_POR_DEFECTO, type PrefsVigilante } from '@/lib/prefs'
import { reproducir, type TipoSonido } from '@/lib/sonidos'
import { enTurno, type VigilanteTurno } from '@/lib/turnos'
import { leerPreferenciaPersonal, guardarPreferenciaPersonal, EVENTO_TEMA, type ModoTema } from '@/lib/theme'
import { Tarjeta, Campo, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from './ui'

// ── Apariencia ─────────────────────────────────────────────────
function Apariencia({ userId }: { userId: string }) {
  const prefs = usePrefs()
  const [tema, setTema] = useState<ModoTema>('auto')
  const [oscuroAhora, setOscuroAhora] = useState(false)

  useEffect(() => {
    const p = leerPreferenciaPersonal()
    setTema(p && p.u === userId ? p.m : 'auto')
    const el = document.documentElement
    const leer = () => setOscuroAhora(el.classList.contains('dark'))
    leer()
    const obs = new MutationObserver(leer)
    obs.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [userId])

  const elegirTema = (nuevo: ModoTema) => {
    setTema(nuevo); guardarPreferenciaPersonal(userId, nuevo); window.dispatchEvent(new Event(EVENTO_TEMA))
  }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Tema" icono={Moon} descripcion="Claro, oscuro o el que defina el administrador. Solo cambia en este equipo.">
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2 max-w-lg">
          {([{ v: 'auto', t: 'Automático', I: Clock }, { v: 'claro', t: 'Siempre claro', I: Sun }, { v: 'oscuro', t: 'Siempre oscuro', I: Moon }] as const).map(({ v, t, I }) => {
            const activo = tema === v
            return (
              <button key={v} role="radio" aria-checked={activo} onClick={() => elegirTema(v)}
                className={`flex flex-col items-center justify-center gap-1.5 px-2 py-3.5 rounded-xl border text-xs font-bold text-center transition-all
                  ${activo ? 'border-brand bg-tint-amber text-ink ring-2 ring-brand/25' : 'border-line bg-surface-2 text-muted-ink hover:text-ink hover:bg-surface-3'}`}>
                <I size={18} className={activo ? 'text-ember' : ''} aria-hidden /> {t}
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-muted-ink">
          {tema === 'auto' ? 'En «Automático» sigue la configuración general del administrador. ' : `Siempre en tema ${tema} en este equipo. `}
          Ahora se ve en tema <b className="text-ink">{oscuroAhora ? 'oscuro' : 'claro'}</b>.
        </p>
      </Tarjeta>

      <Tarjeta titulo="Lectura y comodidad" icono={Type} descripcion="Para ver mejor de noche, con luz directa o desde lejos.">
        <div className="space-y-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2">Tamaño de la letra</p>
            <div role="radiogroup" aria-label="Tamaño de letra" className="grid grid-cols-3 gap-2 max-w-lg">
              {([['normal', 'Normal', 'text-sm'], ['grande', 'Grande', 'text-base'], ['muy-grande', 'Muy grande', 'text-lg']] as const).map(([v, t, c]) => (
                <button key={v} role="radio" aria-checked={prefs.tamano === v} onClick={() => guardarPrefs({ tamano: v })}
                  className={`px-2 py-3 rounded-xl border font-bold transition-all ${c} ${prefs.tamano === v ? 'border-brand bg-tint-amber text-ink ring-2 ring-brand/25' : 'border-line bg-surface-2 text-muted-ink hover:text-ink'}`}>{t}</button>
              ))}
            </div>
          </div>
          <Interruptor activo={prefs.altoContraste} onChange={v => guardarPrefs({ altoContraste: v })} titulo="Alto contraste" descripcion="Bordes y textos más fuertes, para leer con mucha luz." />
          <Interruptor activo={prefs.botonesGrandes} onChange={v => guardarPrefs({ botonesGrandes: v })} titulo="Botones grandes" descripcion="Más fáciles de tocar, sobre todo con guantes o con una sola mano." />
          <Interruptor activo={prefs.reducirMovimiento} onChange={v => guardarPrefs({ reducirMovimiento: v })} titulo="Menos animaciones" descripcion="Quita movimientos y transiciones." />
        </div>
      </Tarjeta>
    </div>
  )
}

// ── Atajos de trabajo ──────────────────────────────────────────
function Atajos() {
  const prefs = usePrefs()
  const [vigs, setVigs] = useState<VigilanteTurno[]>([])
  const [apto, setApto] = useState('')
  const [errorApto, setErrorApto] = useState('')
  const [motivo, setMotivo] = useState('')
  useEffect(() => { getVigilantesQR().then(v => setVigs(v as VigilanteTurno[])).catch(() => { }) }, [])
  const enTurnoAhora = vigs.find(v => enTurno(v))

  const agregarApto = () => {
    const t = apto.trim().replace(/\s+/g, '').replace(/[.,/]/g, '-')
    if (!/^[1-8]-\d{3}$/.test(t)) return setErrorApto('Escríbelo como torre-apto, por ejemplo 5-101.')
    setErrorApto('')
    if (prefs.aptosFavoritos.includes(t)) return setApto('')
    if (prefs.aptosFavoritos.length >= 8) return setErrorApto('Máximo 8 favoritos.')
    guardarPrefs({ aptosFavoritos: [...prefs.aptosFavoritos, t] }); setApto('')
  }
  const agregarMotivo = () => {
    const t = motivo.trim()
    if (!t || prefs.motivos.includes(t) || prefs.motivos.length >= 8) return
    guardarPrefs({ motivos: [...prefs.motivos, t] }); setMotivo('')
  }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Al registrar" icono={Zap} descripcion="Valores que ya vienen elegidos para ahorrarte toques.">
        <div className="grid sm:grid-cols-2 gap-5">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2">Tipo de vehículo inicial</p>
            <div role="radiogroup" aria-label="Tipo inicial" className="grid grid-cols-2 gap-2">
              {([['carro', 'Carro'], ['moto', 'Moto']] as const).map(([v, t]) => (
                <button key={v} role="radio" aria-checked={prefs.tipoDefecto === v} onClick={() => guardarPrefs({ tipoDefecto: v })}
                  className={`py-3 rounded-xl border text-sm font-bold transition-all ${prefs.tipoDefecto === v ? 'border-brand bg-tint-amber text-ink ring-2 ring-brand/25' : 'border-line bg-surface-2 text-muted-ink hover:text-ink'}`}>{t}</button>
              ))}
            </div>
          </div>
          <Campo etiqueta="¿Quién registra en este equipo?" ayuda={enTurnoAhora ? `De turno ahora: ${enTurnoAhora.nombre}.` : 'Si el administrador configuró los turnos, se elige quien está de turno.'}>
            <select className={inputCls} value={prefs.vigilanteDefecto} onChange={e => guardarPrefs({ vigilanteDefecto: e.target.value })}>
              <option value="turno">Quien esté de turno (automático)</option>
              <option value="ninguno">Que yo elija cada vez</option>
              {vigs.map(v => <option key={v.id} value={v.id}>Siempre {v.nombre}</option>)}
            </select>
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Apartamentos frecuentes" icono={Star} descripcion="Aparecen como botones al registrar un visitante: un toque en vez de escribir el apartamento.">
        <div className="flex gap-2 max-w-sm">
          <input className={inputCls} value={apto} onChange={e => { setApto(e.target.value); setErrorApto('') }} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), agregarApto())} placeholder="Ej: 5-101" inputMode="text" aria-label="Apartamento (torre-apto)" />
          <BotonSecundario onClick={agregarApto}><Plus size={15} /> Agregar</BotonSecundario>
        </div>
        {errorApto && <p role="alert" className="mt-2 text-xs font-bold text-red-500">{errorApto}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {prefs.aptosFavoritos.length === 0 && <p className="text-xs text-muted-ink">Aún no tienes favoritos.</p>}
          {prefs.aptosFavoritos.map(a => (
            <span key={a} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl bg-tint-amber text-ink text-xs font-black tabular-nums">
              ★ T{a.split('-')[0]} · {a.split('-')[1]}
              <button onClick={() => guardarPrefs({ aptosFavoritos: prefs.aptosFavoritos.filter(x => x !== a) })} aria-label={`Quitar ${a}`} className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-black/10"><X size={12} /></button>
            </span>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-line-soft">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2">Usados recientemente (se llenan solos)</p>
          {prefs.aptosRecientes.length === 0 ? <p className="text-xs text-muted-ink">Todavía no hay.</p> : (
            <div className="flex flex-wrap items-center gap-2">
              {prefs.aptosRecientes.map(a => <span key={a} className="px-2.5 py-1.5 rounded-lg bg-surface-3 text-ink-2 text-xs font-bold tabular-nums">T{a.split('-')[0]} · {a.split('-')[1]}</span>)}
              <button onClick={() => guardarPrefs({ aptosRecientes: [] })} className="text-xs font-bold text-muted-ink hover:text-red-500 px-2">Borrar</button>
            </div>
          )}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Motivos rápidos para pagos pendientes" descripcion="Se ofrecen como botones cuando un visitante sale sin pagar.">
        <div className="flex gap-2 max-w-md">
          <input className={inputCls} value={motivo} onChange={e => setMotivo(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), agregarMotivo())} placeholder="Escribe un motivo…" maxLength={60} aria-label="Nuevo motivo" />
          <BotonSecundario onClick={agregarMotivo}><Plus size={15} /> Agregar</BotonSecundario>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {prefs.motivos.length === 0 && <p className="text-xs text-muted-ink">Sin motivos rápidos.</p>}
          {prefs.motivos.map(m => (
            <span key={m} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:text-amber-300 text-xs font-bold">
              {m}
              <button onClick={() => guardarPrefs({ motivos: prefs.motivos.filter(x => x !== m) })} aria-label={`Quitar ${m}`} className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-black/10"><X size={12} /></button>
            </span>
          ))}
        </div>
        <button onClick={() => guardarPrefs({ motivos: MOTIVOS_POR_DEFECTO })} className="mt-3 text-xs font-bold text-muted-ink hover:text-ink">Restablecer los de siempre</button>
      </Tarjeta>
    </div>
  )
}

// ── Sonidos y alertas ──────────────────────────────────────────
function Sonidos() {
  const prefs = usePrefs()
  const s = prefs.sonidos
  const set = (c: Partial<PrefsVigilante['sonidos']>) => guardarPrefs({ sonidos: { ...s, ...c } })
  const probar: { t: TipoSonido; label: string }[] = [
    { t: 'ok', label: 'Lectura correcta' }, { t: 'error', label: 'Error' }, { t: 'aviso', label: 'Aviso del administrador' }, { t: 'alerta', label: 'Alerta del sistema' },
  ]
  return (
    <div className="space-y-4">
      <Tarjeta titulo="Sonidos" icono={Volume2} descripcion="Sonidos y vibración de este equipo.">
        <div className="space-y-3 max-w-2xl">
          <Interruptor activo={s.activos} onChange={v => set({ activos: v })} titulo="Sonidos activados" descripcion="Interruptor general." />
          <div className={s.activos ? 'space-y-3' : 'space-y-3 opacity-50 pointer-events-none'}>
            <div className="rounded-xl border border-line-soft bg-surface-2 px-3.5 py-3">
              <label htmlFor="vol" className="flex items-center justify-between text-sm font-bold text-ink">Volumen <span className="tabular-nums text-muted-ink">{s.volumen}%</span></label>
              <input id="vol" type="range" min={0} max={100} step={5} value={s.volumen} onChange={e => set({ volumen: Number(e.target.value) })} className="mt-2 w-full accent-[var(--color-brand-3)]" />
            </div>
            <Interruptor activo={s.escaneo} onChange={v => set({ escaneo: v })} titulo="Al escanear y registrar" descripcion="Tono de confirmación o de error al leer un QR y al registrar entradas y salidas." />
            <Interruptor activo={s.avisos} onChange={v => set({ avisos: v })} titulo="Avisos del administrador" descripcion="Cuando llega un mensaje nuevo." />
            <Interruptor activo={s.alertas} onChange={v => set({ alertas: v })} titulo="Alertas del sistema" descripcion="Vehículo mucho tiempo adentro, pagos atrasados o parqueadero lleno." />
            <Interruptor activo={s.vibrar} onChange={v => set({ vibrar: v })} titulo="Vibración" descripcion="En celulares y tablets que la tengan." />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2">Probar</p>
            <div className="flex flex-wrap gap-2">
              {probar.map(p => <BotonSecundario key={p.t} onClick={() => reproducir(p.t, true)}><Play size={13} /> {p.label}</BotonSecundario>)}
            </div>
          </div>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Qué alertas quiero ver" icono={Eye} descripcion="El administrador define cuándo se activan; aquí eliges cuáles ver y oír en este equipo.">
        <div className="space-y-3 max-w-2xl">
          <Interruptor activo={prefs.alertasVer.tiempo_prolongado} onChange={v => guardarPrefs({ alertasVer: { ...prefs.alertasVer, tiempo_prolongado: v } })} titulo="Vehículo mucho tiempo adentro" />
          <Interruptor activo={prefs.alertasVer.pago_atrasado} onChange={v => guardarPrefs({ alertasVer: { ...prefs.alertasVer, pago_atrasado: v } })} titulo="Pagos pendientes atrasados" />
          <Interruptor activo={prefs.alertasVer.capacidad} onChange={v => guardarPrefs({ alertasVer: { ...prefs.alertasVer, capacidad: v } })} titulo="Parqueadero casi lleno" />
        </div>
      </Tarjeta>
    </div>
  )
}

// ── Ayuda ──────────────────────────────────────────────────────
const GUIA: { p: string; r: string }[] = [
  { p: 'Cómo registro la entrada de un visitante', r: 'En Accesos toca «Visitante», escribe el apartamento (por ejemplo 5-101), la placa, el tipo de vehículo y elige quién registra. Al guardar queda adentro y empieza a contar el tiempo.' },
  { p: 'Cómo registro la salida y cobro', r: 'En la lista de vehículos adentro toca «Salida» (o abre el vehículo y toca «Registrar salida»). Verás el valor a cobrar: elige «Pagó» o «Pendiente». Si queda pendiente escribe el motivo; los botones rápidos te ayudan.' },
  { p: 'Cuántas horas son gratis', r: 'Lo define el administrador. En la pantalla de cada vehículo ves el reloj y cuánto falta para que empiece a cobrar.' },
  { p: 'Cómo entra un propietario', r: 'En Accesos toca «Propietario», escanea su QR con la cámara o busca el apartamento a mano, elige el vehículo y registra la entrada o la salida.' },
  { p: 'Cómo cobro un pago pendiente', r: 'Entra a «Pagos» (si está habilitado), busca el vehículo y toca «Marcar pagado» cuando el visitante cancele.' },
  { p: 'La impresora no imprime', r: 'Revisa que esté encendida y con papel, y que QZ Tray esté abierto en el computador. Si no responde, la aplicación abre la impresión del navegador. Si sigue igual, usa «Reportar un problema».' },
  { p: 'Me equivoqué al registrar', r: 'Avisa al administrador con «Reportar un problema», indicando la placa. Corregir o eliminar registros lo hace el administrador, salvo que haya activado ese permiso para vigilancia.' },
  { p: 'Cambié de turno, ¿qué hago?', r: 'No hace falta cerrar sesión: al registrar, elige tu nombre en «Vigilante». Si el administrador configuró los turnos, tu nombre aparece ya elegido.' },
]

function Ayuda() {
  const cfg = useConfig()
  const supabase = useMemo(() => createClient(), [])
  const [abierta, setAbierta] = useState<number | null>(0)
  const [vigs, setVigs] = useState<VigilanteTurno[]>([])
  const [quien, setQuien] = useState('')
  const [texto, setTexto] = useState('')
  const envio = useGuardado()
  useEffect(() => { getVigilantesQR().then(v => setVigs(v as VigilanteTurno[])).catch(() => { }) }, [])

  const enviar = () => envio.ejecutar(async () => {
    const mensaje = texto.trim()
    if (mensaje.length < 5) return { error: 'Cuéntanos un poco más del problema.' }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'Tu sesión expiró. Entra de nuevo.' }
    const nombre = vigs.find(v => v.id === quien)?.nombre
    const { error } = await supabase.from('notificaciones').insert({
      mensaje: mensaje.slice(0, 500), prioridad: 'normal', destinatario: 'admin',
      creado_por: user.id, creado_por_nombre: nombre ? `Reporte de ${nombre}` : 'Reporte de vigilancia',
    })
    if (error) return { error: 'No se pudo enviar el reporte. Intenta de nuevo.' }
    setTexto('')
  }, 'Reporte enviado. El administrador lo verá en sus avisos.')

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Guía rápida" icono={LifeBuoy} descripcion="Respuestas a lo que más se pregunta en la portería.">
        <ul className="divide-y divide-line-soft rounded-2xl border border-line-soft overflow-hidden">
          {GUIA.map((g, i) => (
            <li key={i}>
              <button onClick={() => setAbierta(abierta === i ? null : i)} aria-expanded={abierta === i}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-surface-2 transition-colors">
                <span className="text-sm font-bold text-ink">{g.p}</span>
                <ChevronDown size={16} className={`shrink-0 text-faint transition-transform ${abierta === i ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {abierta === i && <p className="px-4 pb-4 text-sm text-ink-2 leading-relaxed acc-rise">{g.r}</p>}
            </li>
          ))}
        </ul>
      </Tarjeta>

      <div className="grid xl:grid-cols-2 gap-4 items-start">
        <Tarjeta titulo="Reportar un problema" icono={Send} descripcion="Le llega como aviso al administrador.">
          <div className="space-y-3">
            <Campo etiqueta="¿Quién reporta?">
              <select className={inputCls} value={quien} onChange={e => setQuien(e.target.value)}>
                <option value="">Elige tu nombre</option>{vigs.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="¿Qué pasó?"><textarea className={`${inputCls} resize-none`} rows={4} maxLength={500} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ej: La impresora no imprime desde las 3 p. m." /></Campo>
            <div className="flex items-center gap-3 flex-wrap">
              <BotonGuardar cargando={envio.cargando} onClick={enviar} texto="Enviar reporte" disabled={!quien || texto.trim().length < 5} />
              <span className="text-[11px] text-muted-ink tabular-nums">{texto.length}/500</span>
              <MensajeEstado mensaje={envio.mensaje} />
            </div>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Contacto de la administración" icono={Phone}>
          {cfg.telefono || cfg.email_contacto ? (
            <div className="space-y-2.5">
              {cfg.telefono && <a href={`tel:${cfg.telefono}`} className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-line hover:bg-surface-2 transition-colors"><Phone size={16} className="text-ember" /><span className="text-sm font-bold text-ink">{cfg.telefono}</span></a>}
              {cfg.email_contacto && <a href={`mailto:${cfg.email_contacto}`} className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-line hover:bg-surface-2 transition-colors"><Mail size={16} className="text-ember" /><span className="text-sm font-bold text-ink break-all">{cfg.email_contacto}</span></a>}
            </div>
          ) : <p className="text-sm text-muted-ink">El administrador aún no ha registrado un teléfono o correo de contacto.</p>}
        </Tarjeta>
      </div>
    </div>
  )
}

const SECCIONES = [
  { id: 'apariencia', label: 'Apariencia', desc: 'Tema, letra y comodidad', icon: Palette },
  { id: 'atajos', label: 'Atajos de trabajo', desc: 'Valores iniciales y favoritos', icon: MousePointerClick },
  { id: 'sonidos', label: 'Sonidos y alertas', desc: 'Qué suena y qué avisa', icon: Volume2 },
  { id: 'ayuda', label: 'Ayuda', desc: 'Guía, reportes y contacto', icon: LifeBuoy },
] as const

export default function ConfiguracionVigilante({ userId }: { userId: string }) {
  const [id, setId] = useState<(typeof SECCIONES)[number]['id']>('apariencia')
  useEffect(() => {
    const h = window.location.hash.replace('#', '')
    if (SECCIONES.some(s => s.id === h)) setId(h as any)
  }, [])
  const elegir = (n: typeof id) => { setId(n); history.replaceState(null, '', `#${n}`); window.scrollTo({ top: 0 }) }
  const actual = SECCIONES.find(s => s.id === id)!

  return (
    <div className="min-h-dvh bg-app">
      <Sidebar />
      <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
        <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">
          <header className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember"><Settings size={13} aria-hidden /> Este equipo</p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Configuración</h1>
            <p className="mt-2 text-sm text-muted-ink">{actual.label} · {actual.desc}. Se guarda en este equipo y vale para los tres vigilantes.</p>
          </header>

          <div className="flex flex-col lg:flex-row lg:items-start gap-4">
            <nav aria-label="Secciones"
              className="lg:w-60 xl:w-64 lg:shrink-0 lg:sticky lg:top-4
                max-lg:sticky max-lg:top-[var(--topbar-h)] max-lg:z-20 max-lg:-mx-3 max-lg:px-3 sm:max-lg:-mx-5 sm:max-lg:px-5 max-lg:py-2 max-lg:bg-app/90 max-lg:backdrop-blur-md">
              <ul className="flex lg:flex-col gap-1.5 overflow-x-auto scrollbar-none lg:overflow-visible lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-2">
                {SECCIONES.map(s => {
                  const activo = s.id === id
                  return (
                    <li key={s.id} className="shrink-0 lg:shrink">
                      <button onClick={() => elegir(s.id)} aria-current={activo ? 'page' : undefined}
                        className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap text-left transition-all
                          ${activo ? 'bg-header text-white shadow-sm' : 'text-ink-2 bg-surface-2 lg:bg-transparent hover:bg-surface-3'}`}>
                        <s.icon size={16} className={activo ? 'text-brand' : 'text-muted-ink'} aria-hidden /> {s.label}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </nav>
            <div className="flex-1 min-w-0" key={id}>
              {id === 'apariencia' && <Apariencia userId={userId} />}
              {id === 'atajos' && <Atajos />}
              {id === 'sonidos' && <Sonidos />}
              {id === 'ayuda' && <Ayuda />}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
