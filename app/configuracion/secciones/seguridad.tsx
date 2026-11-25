'use client'
import { useEffect, useRef, useState } from 'react'
import { Lock, KeyRound, ShieldAlert, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { SEGURIDAD_POR_DEFECTO, type ConfigSeguridad } from '@/lib/config'
import { guardarSeguridad, listarCuentas, cambiarPasswordCuenta } from '../actions'
import { fmtCol } from '@/lib/utils'
import { Tarjeta, Campo, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from '../ui'

type Cuenta = { id: string; cedula: string; nombre: string; rol: string; ultimo_acceso: string | null }

function FilaCuenta({ c, esYo }: { c: Cuenta; esYo: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [p1, setP1] = useState(''); const [p2, setP2] = useState('')
  const g = useGuardado()
  const valida = p1.length >= 8 && p1 === p2
  return (
    <li className="py-3.5">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="w-10 h-10 rounded-xl bg-surface-3 text-ink-2 flex items-center justify-center font-black shrink-0">{c.nombre.charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="font-black text-ink flex items-center gap-2 flex-wrap">{c.nombre}
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${c.rol === 'admin' ? 'bg-tint-amber text-ember' : 'bg-surface-3 text-muted-ink'}`}>{c.rol === 'admin' ? 'Administrador' : 'Vigilancia'}</span>
            {esYo && <span className="text-[10px] font-bold text-faint">(tú)</span>}
          </p>
          <p className="text-xs text-muted-ink tabular-nums">Cédula {c.cedula} · Último acceso: {c.ultimo_acceso ? fmtCol(c.ultimo_acceso, { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca'}</p>
        </div>
        <BotonSecundario onClick={() => { setAbierto(a => !a); g.setMensaje(null) }}>{abierto ? <><X size={14} /> Cancelar</> : <><KeyRound size={14} /> Cambiar contraseña</>}</BotonSecundario>
      </div>
      {abierto && (
        <form className="mt-3 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end rounded-2xl border border-line-soft bg-surface-2 p-4"
          onSubmit={e => { e.preventDefault(); g.ejecutar(async () => { const r = await cambiarPasswordCuenta(c.id, p1); if (!r.error) { setP1(''); setP2(''); setAbierto(false) } return r }, 'Contraseña cambiada') }}>
          <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" className={inputCls} value={p1} onChange={e => setP1(e.target.value)} /></Campo>
          <Campo etiqueta="Repite la contraseña"><input type="password" autoComplete="new-password" className={inputCls} value={p2} onChange={e => setP2(e.target.value)} /></Campo>
          <BotonGuardar tipo="submit" cargando={g.cargando} disabled={!valida} texto="Cambiar" />
          {p2 && p1 !== p2 && <p className="sm:col-span-3 text-xs font-bold text-red-500">Las contraseñas no coinciden.</p>}
        </form>
      )}
      {!abierto && g.mensaje && <div className="mt-2"><MensajeEstado mensaje={g.mensaje} /></div>}
    </li>
  )
}

export default function SeccionSeguridad() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [s, setS] = useState<ConfigSeguridad>(SEGURIDAD_POR_DEFECTO)
  const { cargando, mensaje, ejecutar } = useGuardado()
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null)
  const [errorCuentas, setErrorCuentas] = useState('')
  const [yo, setYo] = useState('')

  useEffect(() => { if (cargada && !iniciado.current) { iniciado.current = true; setS(cfg.seguridad) } }, [cargada, cfg])
  useEffect(() => {
    listarCuentas().then(r => { setCuentas(r.cuentas); if (r.error) setErrorCuentas(r.error) })
    createClient().auth.getUser().then(({ data }) => setYo(data.user?.id ?? ''))
  }, [])

  const opciones = (vals: number[], f: (n: number) => string) => vals.map(n => <option key={n} value={n}>{f(n)}</option>)

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Inicio de sesión" icono={ShieldAlert} descripcion="Protege la entrada a la aplicación.">
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo etiqueta="Intentos fallidos permitidos" ayuda="Al superarlos se bloquea ese equipo.">
            <select className={inputCls} value={s.max_intentos} onChange={e => setS({ ...s, max_intentos: Number(e.target.value) })}>{opciones([3, 5, 8, 10], n => `${n} intentos`)}</select>
          </Campo>
          <Campo etiqueta="Tiempo de bloqueo" ayuda="Cuánto debe esperar para intentar de nuevo.">
            <select className={inputCls} value={s.bloqueo_minutos} onChange={e => setS({ ...s, bloqueo_minutos: Number(e.target.value) })}>{opciones([5, 15, 30, 60], n => `${n} minutos`)}</select>
          </Campo>
          <Campo etiqueta="Cerrar sesión por inactividad" ayuda="Útil en equipos compartidos. En la portería suele dejarse en «Nunca».">
            <select className={inputCls} value={s.inactividad_minutos} onChange={e => setS({ ...s, inactividad_minutos: Number(e.target.value) })}>
              <option value={0}>Nunca</option>{opciones([5, 10, 15, 30, 60], n => `${n} minutos`)}
            </select>
          </Campo>
        </div>
        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <BotonGuardar cargando={cargando} onClick={() => ejecutar(() => guardarSeguridad(s))} />
          <MensajeEstado mensaje={mensaje} />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Cuentas de acceso" icono={Lock} descripcion="Quién puede entrar a la aplicación y cuándo lo hizo por última vez. Aquí puedes cambiar cualquier contraseña (por ejemplo, la del usuario de vigilancia que comparten los tres vigilantes).">
        {errorCuentas && <p role="alert" className="text-xs font-bold text-red-500 mb-3">{errorCuentas}</p>}
        {cuentas === null ? <p className="text-sm text-muted-ink">Cargando…</p> : (
          <ul className="divide-y divide-line-soft">{cuentas.map(c => <FilaCuenta key={c.id} c={c} esYo={c.id === yo} />)}</ul>
        )}
      </Tarjeta>
    </div>
  )
}
