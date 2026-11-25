'use client'
// Sonidos y vibración de la aplicación (generados con Web Audio, no hay archivos de audio).
// Respetan las preferencias del dispositivo (Configuración del vigilante → Sonidos y alertas).

import { leerPrefs } from './prefs'

export type TipoSonido = 'ok' | 'error' | 'aviso' | 'alerta'

let ctx: AudioContext | null = null
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  return ctx
}

/** Los navegadores solo dejan sonar tras un toque del usuario: se llama al primer toque */
export function desbloquearAudio() {
  try { audio()?.resume() } catch { /* noop */ }
}

const TONOS: Record<TipoSonido, { f: number; d: number; t: number; tipo?: OscillatorType }[]> = {
  ok: [{ f: 880, d: 0.09, t: 0 }, { f: 1318, d: 0.14, t: 0.1 }],
  error: [{ f: 220, d: 0.22, t: 0, tipo: 'square' }, { f: 165, d: 0.3, t: 0.25, tipo: 'square' }],
  aviso: [{ f: 660, d: 0.12, t: 0 }, { f: 880, d: 0.18, t: 0.16 }],
  alerta: [{ f: 988, d: 0.14, t: 0 }, { f: 988, d: 0.14, t: 0.22 }, { f: 988, d: 0.2, t: 0.44 }],
}
const VIBRACION: Record<TipoSonido, number[]> = { ok: [60], error: [180, 80, 180], aviso: [100, 60, 100], alerta: [200, 100, 200, 100, 200] }

/** `forzar` ignora los interruptores (para el botón "Probar"), pero respeta el volumen */
export function reproducir(tipo: TipoSonido, forzar = false) {
  const p = leerPrefs().sonidos
  if (!forzar) {
    if (!p.activos) return
    const habilitado = tipo === 'aviso' ? p.avisos : tipo === 'alerta' ? p.alertas : p.escaneo
    if (!habilitado) return
  }
  if ((forzar || p.vibrar) && typeof navigator !== 'undefined') navigator.vibrate?.(VIBRACION[tipo])
  const c = audio()
  if (!c || p.volumen <= 0) return
  try {
    if (c.state === 'suspended') c.resume()
    const gananciaMaxima = 0.25 * (p.volumen / 100)
    for (const n of TONOS[tipo]) {
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.type = n.tipo ?? 'sine'
      osc.frequency.value = n.f
      const t0 = c.currentTime + n.t
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gananciaMaxima), t0 + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d)
      osc.connect(g).connect(c.destination)
      osc.start(t0)
      osc.stop(t0 + n.d + 0.03)
    }
  } catch { /* audio no disponible */ }
}
