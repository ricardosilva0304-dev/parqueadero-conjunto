'use client'
// Preferencias del vigilante en ESTE dispositivo. Los tres vigilantes comparten el mismo
// usuario, así que se guardan en el equipo (localStorage) y no por persona.

import { useSyncExternalStore } from 'react'

export type PrefsVigilante = {
  tamano: 'normal' | 'grande' | 'muy-grande'
  altoContraste: boolean
  botonesGrandes: boolean
  reducirMovimiento: boolean
  tipoDefecto: 'carro' | 'moto'
  vigilanteDefecto: string            // 'turno' | 'ninguno' | id de un vigilante
  aptosFavoritos: string[]            // "5-202"
  aptosRecientes: string[]            // se llena solo con los últimos usados
  motivos: string[]                   // motivos rápidos para pagos pendientes
  sonidos: { activos: boolean; volumen: number; escaneo: boolean; avisos: boolean; alertas: boolean; vibrar: boolean }
  alertasVer: { tiempo_prolongado: boolean; pago_atrasado: boolean; capacidad: boolean }
}

export const MOTIVOS_POR_DEFECTO = ['No tenía efectivo', 'Lo paga el propietario', 'Cortesía autorizada', 'Se cobra en la próxima visita']

export const PREFS_POR_DEFECTO: PrefsVigilante = {
  tamano: 'normal',
  altoContraste: false,
  botonesGrandes: false,
  reducirMovimiento: false,
  tipoDefecto: 'carro',
  vigilanteDefecto: 'turno',
  aptosFavoritos: [],
  aptosRecientes: [],
  motivos: MOTIVOS_POR_DEFECTO,
  sonidos: { activos: true, volumen: 70, escaneo: true, avisos: true, alertas: true, vibrar: true },
  alertasVer: { tiempo_prolongado: true, pago_atrasado: true, capacidad: true },
}

export const PREFS_KEY = 'vig-prefs-v1'
const EVENTO = 'vig-prefs-cambio'

const lista = (v: any, max: number): string[] =>
  Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 80)).slice(0, max) : []

export function normalizarPrefs(raw: any): PrefsVigilante {
  const d = PREFS_POR_DEFECTO
  const s = raw?.sonidos, a = raw?.alertasVer
  const vol = Number(s?.volumen)
  return {
    tamano: raw?.tamano === 'grande' || raw?.tamano === 'muy-grande' ? raw.tamano : 'normal',
    altoContraste: raw?.altoContraste === true,
    botonesGrandes: raw?.botonesGrandes === true,
    reducirMovimiento: raw?.reducirMovimiento === true,
    tipoDefecto: raw?.tipoDefecto === 'moto' ? 'moto' : 'carro',
    vigilanteDefecto: typeof raw?.vigilanteDefecto === 'string' && raw.vigilanteDefecto ? raw.vigilanteDefecto : d.vigilanteDefecto,
    aptosFavoritos: lista(raw?.aptosFavoritos, 8),
    aptosRecientes: lista(raw?.aptosRecientes, 6),
    motivos: Array.isArray(raw?.motivos) ? lista(raw.motivos, 8) : d.motivos,
    sonidos: {
      activos: s?.activos ?? d.sonidos.activos,
      volumen: Number.isFinite(vol) ? Math.min(100, Math.max(0, Math.round(vol))) : d.sonidos.volumen,
      escaneo: s?.escaneo ?? d.sonidos.escaneo,
      avisos: s?.avisos ?? d.sonidos.avisos,
      alertas: s?.alertas ?? d.sonidos.alertas,
      vibrar: s?.vibrar ?? d.sonidos.vibrar,
    },
    alertasVer: {
      tiempo_prolongado: a?.tiempo_prolongado ?? true,
      pago_atrasado: a?.pago_atrasado ?? true,
      capacidad: a?.capacidad ?? true,
    },
  }
}

let cache: { raw: string | null; valor: PrefsVigilante } = { raw: null, valor: PREFS_POR_DEFECTO }

export function leerPrefs(): PrefsVigilante {
  if (typeof window === 'undefined') return PREFS_POR_DEFECTO
  let raw: string | null = null
  try { raw = localStorage.getItem(PREFS_KEY) } catch { /* noop */ }
  if (raw === cache.raw) return cache.valor
  let valor = PREFS_POR_DEFECTO
  if (raw) { try { valor = normalizarPrefs(JSON.parse(raw)) } catch { /* valor dañado */ } }
  cache = { raw, valor }
  return valor
}

export function guardarPrefs(cambios: Partial<PrefsVigilante>) {
  const nuevo = normalizarPrefs({ ...leerPrefs(), ...cambios })
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(nuevo)) } catch { /* noop */ }
  aplicarPrefsDOM(nuevo)
  window.dispatchEvent(new Event(EVENTO))
}

/** Recuerda un apartamento usado (para el atajo "recientes") */
export function recordarApto(clave: string) {
  const p = leerPrefs()
  const sin = p.aptosRecientes.filter(x => x !== clave)
  guardarPrefs({ aptosRecientes: [clave, ...sin].slice(0, 6) })
}

export function usePrefs(): PrefsVigilante {
  return useSyncExternalStore(
    cb => {
      window.addEventListener(EVENTO, cb)
      window.addEventListener('storage', cb)
      return () => { window.removeEventListener(EVENTO, cb); window.removeEventListener('storage', cb) }
    },
    leerPrefs,
    () => PREFS_POR_DEFECTO,
  )
}

/** Clases en <html> que activan tamaño de letra, contraste, botones grandes y sin animaciones */
export function aplicarPrefsDOM(p: PrefsVigilante) {
  if (typeof document === 'undefined') return
  const c = document.documentElement.classList
  c.toggle('fs-grande', p.tamano === 'grande')
  c.toggle('fs-muy-grande', p.tamano === 'muy-grande')
  c.toggle('alto-contraste', p.altoContraste)
  c.toggle('botones-grandes', p.botonesGrandes)
  c.toggle('sin-animaciones', p.reducirMovimiento)
}

/** Script para <head>: aplica las preferencias antes de pintar */
export const SCRIPT_PREFS_INICIAL = `(function(){try{
var r=localStorage.getItem('${PREFS_KEY}');if(!r)return;var p=JSON.parse(r),c=document.documentElement.classList;
if(p.tamano==='grande')c.add('fs-grande');if(p.tamano==='muy-grande')c.add('fs-muy-grande');
if(p.altoContraste)c.add('alto-contraste');if(p.botonesGrandes)c.add('botones-grandes');if(p.reducirMovimiento)c.add('sin-animaciones');
}catch(e){}})();`
