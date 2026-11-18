'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  aplicarTema, resolverOscuro, guardarHorario, guardarModo, hhmmAMinutos, leerHorarioGuardado,
  leerModoGuardado, normalizarModo, msHastaProximoCambio, HORARIO_POR_DEFECTO,
  type HorarioTema, type ModoTema,
} from '@/lib/theme'

/**
 * Mantiene el tema (clase `dark` en <html>) sincronizado, en tiempo real y sin recargar:
 *  - Modo automático: cambia solo cuando llega la hora configurada en Configuración (hora Colombia).
 *  - Modo claro / oscuro: el tema queda fijo, sin importar la hora.
 *  - Si el admin cambia las horas, todos los usuarios conectados lo reciben al instante
 *    (Supabase Realtime sobre la tabla `configuracion`).
 * No pinta nada; el valor inicial lo pone el script de <head> (ver layout.tsx).
 */
export function ThemeSync() {
  useEffect(() => {
    const supabase = createClient()
    let horario: HorarioTema = leerHorarioGuardado()
    let modo: ModoTema = leerModoGuardado()
    let timer: ReturnType<typeof setTimeout> | undefined

    const aplicar = () => aplicarTema(resolverOscuro(modo, horario))

    const programar = () => {
      clearTimeout(timer)
      aplicar()
      // Despierta justo en la próxima hora límite (+0.5 s de margen). Máximo ~24 h < límite de setTimeout.
      timer = setTimeout(programar, msHastaProximoCambio(horario) + 500)
    }

    const recibirHorario = (fila: { tema_oscuro_desde?: string | null; tema_claro_desde?: string | null; tema_modo?: string | null } | null) => {
      if (!fila) return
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

    // Tiempo real: el admin cambia las horas → todos se actualizan sin recargar.
    const canal = supabase
      .channel('tema_horario')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion' },
        (payload) => recibirHorario(payload.new as any))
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
      supabase.removeChannel(canal)
    }
  }, [])

  return null
}
