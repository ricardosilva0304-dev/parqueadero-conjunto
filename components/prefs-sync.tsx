'use client'
// Aplica las preferencias del dispositivo (tamaño de letra, contraste, botones grandes,
// sin animaciones) y habilita el audio con el primer toque (los navegadores lo exigen).

import { useEffect } from 'react'
import { usePrefs, aplicarPrefsDOM } from '@/lib/prefs'
import { desbloquearAudio } from '@/lib/sonidos'

export function PrefsSync() {
  const prefs = usePrefs()
  useEffect(() => { aplicarPrefsDOM(prefs) }, [prefs])
  useEffect(() => {
    const una = () => { desbloquearAudio(); window.removeEventListener('pointerdown', una) }
    window.addEventListener('pointerdown', una)
    return () => window.removeEventListener('pointerdown', una)
  }, [])
  return null
}
