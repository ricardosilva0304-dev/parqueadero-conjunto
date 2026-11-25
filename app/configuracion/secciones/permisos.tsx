'use client'
import { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Eye, Hand } from 'lucide-react'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { PERMISOS, permisosPorDefecto, type PermisosVigilante } from '@/lib/config'
import { guardarPermisos } from '../actions'
import { Tarjeta, Interruptor, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from '../ui'

export default function SeccionPermisos() {
  const cfg = useConfig()
  const cargada = useConfigCargada()
  const iniciado = useRef(false)
  const [p, setP] = useState<PermisosVigilante>(permisosPorDefecto())
  const { cargando, mensaje, ejecutar } = useGuardado()

  useEffect(() => {
    if (!cargada || iniciado.current) return
    iniciado.current = true
    setP(cfg.permisos)
  }, [cargada, cfg])

  const grupo = (g: 'ver' | 'accion') => PERMISOS.filter(x => x.grupo === g)
  const activos = PERMISOS.filter(x => p[x.clave]).length

  return (
    <div className="space-y-4">
      <Tarjeta titulo="Permisos del vigilante" icono={ShieldCheck}
        descripcion="Decide qué puede ver y hacer el usuario de vigilancia. El administrador siempre puede todo. Los cambios se aplican al instante.">
        <div className="grid xl:grid-cols-2 gap-6">
          <div>
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-ink mb-3"><Eye size={14} className="text-ember" /> Secciones que puede ver</p>
            <div className="space-y-2">
              {grupo('ver').map(x => <Interruptor key={x.clave} activo={p[x.clave]} onChange={v => setP({ ...p, [x.clave]: v })} titulo={x.label} descripcion={x.desc} />)}
            </div>
            <p className="mt-3 text-[11px] text-muted-ink">Accesos (la pantalla principal) y Configuración siempre están disponibles. Ocultar una sección quita el botón del menú y bloquea la entrada por dirección.</p>
          </div>
          <div>
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-ink mb-3"><Hand size={14} className="text-ember" /> Qué puede hacer</p>
            <div className="space-y-2">
              {grupo('accion').map(x => <Interruptor key={x.clave} activo={p[x.clave]} onChange={v => setP({ ...p, [x.clave]: v })} titulo={x.label} descripcion={x.desc} />)}
            </div>
          </div>
        </div>
        <div className="mt-6 flex items-center gap-3 flex-wrap">
          <BotonGuardar cargando={cargando} onClick={() => ejecutar(() => guardarPermisos(p))} />
          <BotonSecundario onClick={() => setP(permisosPorDefecto())}>Restablecer recomendados</BotonSecundario>
          <span className="text-xs text-muted-ink">{activos} de {PERMISOS.length} permisos activos</span>
          <MensajeEstado mensaje={mensaje} />
        </div>
      </Tarjeta>
    </div>
  )
}
