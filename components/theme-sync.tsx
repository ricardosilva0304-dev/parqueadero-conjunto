'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  aplicarTema, resolverOscuro, guardarHorario, guardarModo, hhmmAMinutos, leerHorarioGuardado,
  leerModoGuardado, leerPreferenciaPersonal, borrarPreferenciaPersonal, normalizarModo, msHastaProximoCambio,
  HORARIO_POR_DEFECTO, EVENTO_TEMA,
  type HorarioTema, type ModoTema,
} from '@/lib/theme'
import { publicarConfig } from '@/lib/config-store'
import { aplicarMarca } from '@/lib/brand'

/**
 * Mantiene el tema (clase `dark` en <html>) sincronizado, en tiempo real y sin recargar:
 *  - Modo automático: cambia solo cuando llega la hora configurada en Configuración (hora Colombia).
 *  - Modo claro / oscuro: el tema queda fijo, sin importar la hora.
 *  - Si el admin cambia las horas, todos los usuarios conectados lo reciben al instante
 *    (Supabase Realtime sobre la tabla `configuracion`).
 * También reparte la configuración al resto de la app (lib/config-store.ts) y aplica el color de marca.
 * No pinta nada; el valor inicial lo pone el script de <head> (ver layout.tsx).
 */
export function ThemeSync() {
  useEffect(() => {
    const supabase = createClient()
    let horario: HorarioTema = leerHorarioGuardado()
    let modo: ModoTema = leerModoGuardado()
    let timer: ReturnType<typeof setTimeout> | undefined

    // Prioridad: preferencia personal (claro/oscuro) → modo general → horario.
    // Se relee de localStorage para respetar cambios hechos desde Configuración.
    const aplicar = () => {
      modo = leerModoGuardado()
      const personal = leerPreferenciaPersonal()
      aplicarTema(resolverOscuro(personal?.m ?? modo, horario))
    }

    const programar = () => {
      clearTimeout(timer)
      aplicar()
      // Despierta justo en la próxima hora límite (+0.5 s de margen). Máximo ~24 h < límite de setTimeout.
      timer = setTimeout(programar, msHastaProximoCambio(horario) + 500)
    }

    const recibirHorario = (fila: { tema_oscuro_desde?: string | null; tema_claro_desde?: string | null; tema_modo?: string | null; color_marca?: string | null } | null) => {
      if (!fila) return
      // La configuración completa queda disponible para toda la app (useConfig) y el color de marca se aplica
      publicarConfig(fila)
      aplicarMarca(fila.color_marca || 'cian')
      modo = normalizarModo(fila.tema_modo)
      guardarModo(modo)
      horario = {
        oscuroDesde: hhmmAMinutos(fila.tema_oscuro_desde, HORARIO_POR_DEFECTO.oscuroDesde),
        claroDesde: hhmmAMinutos(fila.tema_claro_desde, HORARIO_POR_DEFECTO.claroDesde),
      }
      guardarHorario(horario)
      programar()
    }

    const consultar = () =>
      supabase.from('configuracion').select('*').eq('id', 1).maybeSingle()
        .then(({ data }) => recibirHorario(data))

    programar()
    consultar()

    // Una preferencia personal es de quien la eligió: si ahora hay otra sesión, se descarta.
    supabase.auth.getSession().then(({ data: { session } }) => {
      const p = leerPreferenciaPersonal()
      if (p && session?.user && p.u !== session.user.id) { borrarPreferenciaPersonal(); aplicar() }
    })
    window.addEventListener(EVENTO_TEMA, aplicar)

    // Tiempo real: el admin cambia las horas → todos se actualizan sin recargar.
    const canal = supabase
      .channel('tema_horario')
      // Se vuelve a consultar la fila completa: en el evento en tiempo real los campos grandes
      // que no cambiaron (p. ej. el logo) no vienen incluidos.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion' }, () => { consultar() })
      .subscribe()

    // Red de seguridad: si el equipo estuvo en reposo o la pestaña en segundo plano.
    const alVolver = () => { if (document.visibilityState === 'visible') { programar(); consultar() } }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    const repaso = setInterval(aplicar, 30_000)

    return () => {
      clearTimeout(timer)
      clearInterval(repaso)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
      window.removeEventListener(EVENTO_TEMA, aplicar)
      supabase.removeChannel(canal)
    }
  }, [])

  return null
}
