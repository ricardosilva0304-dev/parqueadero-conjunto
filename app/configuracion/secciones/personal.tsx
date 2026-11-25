'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Users, Plus, Pencil, Trash2, Clock, UserCheck, X, Radio } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { crearVigilante, editarVigilante, eliminarVigilante, cambiarEstadoVigilante, guardarTurnoVigilante, getActividadVigilantes } from '../actions'
import { enTurno, DIAS_CORTOS, DIAS_LARGOS, hhmm } from '@/lib/turnos'
import { fmtCol } from '@/lib/utils'
import { Tarjeta, Campo, Interruptor, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario, Vacio } from '../ui'

type Vig = { id: string; nombre: string; cedula: string; activo: boolean; turno_inicio: string | null; turno_fin: string | null; dias_turno: number[] | null }

function FilaVigilante({ v, ultima, alCambiar }: { v: Vig; ultima?: string; alCambiar: () => void }) {
  const [ini, setIni] = useState(hhmm(v.turno_inicio))
  const [fin, setFin] = useState(hhmm(v.turno_fin))
  const [dias, setDias] = useState<number[]>(v.dias_turno ?? [])
  const [editando, setEditando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const turno = useGuardado()
  const datos = useGuardado()
  const estado = useGuardado()

  const ahora = enTurno({ ...v, turno_inicio: ini || null, turno_fin: fin || null, dias_turno: dias })
  const sucio = ini !== hhmm(v.turno_inicio) || fin !== hhmm(v.turno_fin) || JSON.stringify([...dias].sort()) !== JSON.stringify([...(v.dias_turno ?? [])].sort())

  return (
    <li className={`rounded-2xl border bg-surface p-4 ${v.activo ? 'border-line' : 'border-line-soft opacity-80'}`}>
      <div className="flex items-start gap-3">
        <span className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-base shrink-0 ${v.activo ? 'bg-gradient-to-br from-brand to-brand-2 text-brand-ink' : 'bg-surface-3 text-faint'}`}>
          {v.nombre.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-black text-ink truncate">{v.nombre}</p>
          <p className="text-xs text-muted-ink tabular-nums">Cédula {v.cedula}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {v.activo && ahora && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase tracking-wide"><Radio size={10} /> En turno ahora</span>}
            {!v.activo && <span className="px-2 py-0.5 rounded-md bg-surface-3 text-muted-ink text-[10px] font-extrabold uppercase tracking-wide">Desactivado</span>}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-ink">
            Última actividad: <span className="font-bold text-ink-2">{ultima ? fmtCol(ultima, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'sin registros'}</span>
          </p>
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={() => setEditando(e => !e)} aria-label="Editar datos" className="w-9 h-9 rounded-lg flex items-center justify-center text-ink-2 hover:bg-surface-3"><Pencil size={15} /></button>
          <button onClick={() => setBorrando(b => !b)} aria-label="Eliminar" className="w-9 h-9 rounded-lg flex items-center justify-center text-red-500 hover:bg-red-50"><Trash2 size={15} /></button>
        </div>
      </div>

      {editando && (
        <form className="mt-4 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end"
          onSubmit={e => { e.preventDefault(); const fd = new FormData(e.currentTarget); datos.ejecutar(async () => { const r = await editarVigilante(v.id, fd); if (!r.error) { alCambiar(); setEditando(false) } return r }) }}>
          <Campo etiqueta="Nombre"><input name="nombre" defaultValue={v.nombre} className={inputCls} required minLength={3} /></Campo>
          <Campo etiqueta="Cédula"><input name="cedula" defaultValue={v.cedula} className={inputCls} required inputMode="numeric" /></Campo>
          <BotonGuardar tipo="submit" cargando={datos.cargando} texto="Guardar" />
          <div className="sm:col-span-3"><MensajeEstado mensaje={datos.mensaje} /></div>
        </form>
      )}

      {borrando && (
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 flex items-center gap-3 flex-wrap">
          <p className="text-xs font-semibold text-red-600 dark:text-red-300 flex-1 min-w-[12rem]">Los registros que hizo se conservan, pero ya no podrás elegirlo. Si solo se va de turno, mejor desactívalo.</p>
          <BotonSecundario peligro onClick={() => estado.ejecutar(async () => { const r = await eliminarVigilante(v.id); if (!r.error) alCambiar(); return r }, 'Eliminado')}>Eliminar</BotonSecundario>
          <BotonSecundario onClick={() => setBorrando(false)}>Cancelar</BotonSecundario>
          <MensajeEstado mensaje={estado.mensaje} />
        </div>
      )}

      <div className="mt-4 space-y-4 border-t border-line-soft pt-4">
        <Interruptor activo={v.activo} titulo="Activo" descripcion="Los desactivados no aparecen al elegir quién registra."
          onChange={a => estado.ejecutar(async () => { const r = await cambiarEstadoVigilante(v.id, a); if (!r.error) alCambiar(); return r }, a ? 'Activado' : 'Desactivado')} />

        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-ink mb-2 flex items-center gap-1.5"><Clock size={12} /> Turno</p>
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <Campo etiqueta="Inicia"><input type="time" className={inputCls} value={ini} onChange={e => setIni(e.target.value)} /></Campo>
            <Campo etiqueta="Termina"><input type="time" className={inputCls} value={fin} onChange={e => setFin(e.target.value)} /></Campo>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Días del turno">
            {DIAS_CORTOS.map((d, i) => {
              const on = dias.includes(i)
              return (
                <button key={i} type="button" aria-pressed={on} aria-label={DIAS_LARGOS[i]} onClick={() => setDias(on ? dias.filter(x => x !== i) : [...dias, i])}
                  className={`w-10 h-10 rounded-xl text-xs font-black transition-all ${on ? 'bg-header text-white' : 'bg-surface-2 text-muted-ink hover:bg-surface-3'}`}>{d}</button>
              )
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted-ink">Sin días marcados = todos los días. Si termina más temprano de lo que empieza, es un turno nocturno.</p>
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <BotonGuardar cargando={turno.cargando} disabled={!sucio} texto="Guardar turno"
              onClick={() => turno.ejecutar(async () => { const r = await guardarTurnoVigilante(v.id, ini || null, fin || null, dias); if (!r.error) alCambiar(); return r })} />
            {(ini || fin) && <BotonSecundario onClick={() => { setIni(''); setFin(''); setDias([]) }}>Quitar turno</BotonSecundario>}
            <MensajeEstado mensaje={turno.mensaje} />
          </div>
        </div>
      </div>
    </li>
  )
}

export default function SeccionPersonal() {
  const supabase = useMemo(() => createClient(), [])
  const [lista, setLista] = useState<Vig[] | null>(null)
  const [actividad, setActividad] = useState<Record<string, string>>({})
  const [nuevo, setNuevo] = useState(false)
  const alta = useGuardado()

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('vigilantes').select('*').order('nombre')
    setLista((data ?? []) as Vig[])
    try { setActividad(await getActividadVigilantes()) } catch { /* sin actividad */ }
  }, [supabase])
  useEffect(() => { cargar() }, [cargar])

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Personal de vigilancia" icono={Users}
        descripcion="Los tres vigilantes entran con el mismo usuario y eligen su nombre al registrar. Con el turno, la aplicación sugiere automáticamente quién está de turno.">
        <div className="flex items-center gap-3 flex-wrap">
          <BotonSecundario onClick={() => setNuevo(n => !n)}>{nuevo ? <><X size={15} /> Cancelar</> : <><Plus size={15} /> Agregar vigilante</>}</BotonSecundario>
          <span className="text-xs text-muted-ink">{lista ? `${lista.filter(v => v.activo).length} activos de ${lista.length}` : 'Cargando…'}</span>
        </div>
        {nuevo && (
          <form className="mt-4 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end rounded-2xl border border-line-soft bg-surface-2 p-4"
            onSubmit={e => {
              e.preventDefault(); const form = e.currentTarget; const fd = new FormData(form)
              alta.ejecutar(async () => { const r = await crearVigilante(fd); if (!r.error) { form.reset(); setNuevo(false); cargar() } return r }, 'Vigilante agregado')
            }}>
            <Campo etiqueta="Nombre completo"><input name="nombre" className={inputCls} required minLength={3} placeholder="Nombre y apellido" /></Campo>
            <Campo etiqueta="Cédula"><input name="cedula" className={inputCls} required inputMode="numeric" placeholder="Solo números" /></Campo>
            <BotonGuardar tipo="submit" cargando={alta.cargando} texto="Agregar" />
            <div className="sm:col-span-3"><MensajeEstado mensaje={alta.mensaje} /></div>
          </form>
        )}
        {!nuevo && alta.mensaje && <div className="mt-3"><MensajeEstado mensaje={alta.mensaje} /></div>}
      </Tarjeta>

      {lista === null ? null : lista.length === 0 ? (
        <Tarjeta titulo="Sin vigilantes"><Vacio icono={UserCheck} texto="Agrega el primer vigilante para poder registrar entradas y salidas." /></Tarjeta>
      ) : (
        <ul className="grid lg:grid-cols-2 gap-4 items-start">
          {lista.map(v => <FilaVigilante key={`${v.id}-${v.turno_inicio}-${v.turno_fin}-${(v.dias_turno ?? []).join()}-${v.nombre}`} v={v} ultima={actividad[v.id]} alCambiar={cargar} />)}
        </ul>
      )}
    </div>
  )
}
