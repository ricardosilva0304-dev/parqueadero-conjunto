'use client'

import { useEffect } from 'react'
import { esHorarioDiurnoColombia, msHastaProximoCambioTema } from '@/lib/theme'

/**
 * Mantiene la clase `dark` en <html> sincronizada con la hora de
 * Colombia, en tiempo real, sin intervención del usuario:
 *   - 6:00am → 5:59pm  = tema claro
 *   - 6:00pm → 5:59am  = tema oscuro
 *
 * No pinta nada: solo alterna la clase. El valor inicial ya lo pone
 * el script inline en <head> (ver layout.tsx) para evitar parpadeo
 * (FOUC) antes de la hidratación.
 */
export function ThemeSync() {
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>

    const aplicarTema = () => {
      const claro = esHorarioDiurnoColombia()
      document.documentElement.classList.toggle('dark', !claro)
    }

    const programarSiguienteChequeo = () => {
      aplicarTema()
      // Programamos el chequeo justo para el próximo cruce de 6am/6pm,
      // con un pequeño margen para asegurarnos de que ya cruzamos el minuto.
      const espera = Math.max(msHastaProximoCambioTema(), 1000) + 1000
      timeoutId = setTimeout(programarSiguienteChequeo, espera)
    }

    programarSiguienteChequeo()

    // Red de seguridad: si el dispositivo estuvo en reposo/segundo plano
    // y el setTimeout no se disparó a tiempo, revisamos al recuperar foco.
    const alVolverFoco = () => aplicarTema()
    document.addEventListener('visibilitychange', alVolverFoco)
    window.addEventListener('focus', alVolverFoco)

    return () => {
      clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', alVolverFoco)
      window.removeEventListener('focus', alVolverFoco)
    }
  }, [])

  return null
}
