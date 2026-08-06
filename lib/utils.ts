import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ── Zona horaria Colombia (UTC-5) ─────────────────────────────
// Colombia no observa horario de verano, siempre es UTC-5.
// Usamos offset fijo para no depender del soporte de la zona
// 'America/Bogota' en el entorno de Vercel (que corre en UTC).
//
// IMPORTANTE: Vercel Edge/Node corre en UTC. El navegador del usuario
// también puede estar en cualquier zona. Por eso SIEMPRE especificamos
// timeZone: 'America/Bogota' en Intl / toLocaleString, o calculamos
// manualmente con COL_OFFSET_MS.

const COL_OFFSET_MS = -5 * 60 * 60 * 1000

/** Retorna la fecha de hoy en Colombia como string YYYY-MM-DD */
export function hoyCol(): string {
  return new Date(Date.now() + COL_OFFSET_MS).toISOString().split('T')[0]
}

/** Primer día del mes actual en Colombia como string YYYY-MM-DD */
export function primerDiaMesCol(): string {
  const d = new Date(Date.now() + COL_OFFSET_MS)
  d.setUTCDate(1)
  return d.toISOString().split('T')[0]
}

/**
 * Convierte una fecha local YYYY-MM-DD a rango UTC para queries en Supabase.
 * Ejemplo: '2026-06-03' → { desde: '2026-06-03T05:00:00Z', hasta: '2026-06-04T04:59:59Z' }
 */
export function diaColAUTC(fecha: string): { desde: string; hasta: string } {
  return {
    desde: `${fecha}T00:00:00-05:00`,
    hasta: `${fecha}T23:59:59-05:00`,
  }
}

// ── Helpers de formato en hora Colombia ──────────────────────
// Estas funciones garantizan que la hora mostrada siempre sea
// la de Colombia (UTC-5), sin importar la zona del servidor o navegador.

const COL_TZ = 'America/Bogota'

/**
 * Formatea un ISO string como fecha+hora en hora Colombia.
 * Ej: "02/06/2026, 7:38 p. m."
 */
export function fmtCol(iso: string, opts?: Intl.DateTimeFormatOptions): string {
  const defaults: Intl.DateTimeFormatOptions = {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
    timeZone: COL_TZ,
  }
  return new Date(iso).toLocaleString('es-CO', { ...defaults, ...opts, timeZone: COL_TZ })
}

/**
 * Formatea un ISO string mostrando solo la hora (sin fecha) en hora Colombia.
 * Ej: "7:38 p. m."
 */
export function fmtHoraCol(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', {
    hour: '2-digit', minute: '2-digit', hour12: true,
    timeZone: COL_TZ,
  })
}

/**
 * Formatea un ISO string mostrando solo la fecha en hora Colombia.
 * Ej: "02/06/2026"
 */
export function fmtFechaCol(iso: string, opts?: Intl.DateTimeFormatOptions): string {
  const defaults: Intl.DateTimeFormatOptions = {
    day: '2-digit', month: '2-digit', year: 'numeric',
    timeZone: COL_TZ,
  }
  return new Date(iso).toLocaleDateString('es-CO', { ...defaults, ...opts, timeZone: COL_TZ })
}

/**
 * Formatea una fecha YYYY-MM-DD como texto legible en Colombia.
 * Ej: "lunes, 2 de junio"
 */
export function fmtFechaTextoCol(fechaYMD: string, opts?: Intl.DateTimeFormatOptions): string {
  // Añadimos T12:00:00 para evitar que el timezone shift cambie el día
  const defaults: Intl.DateTimeFormatOptions = {
    weekday: 'long', day: 'numeric', month: 'long',
    timeZone: COL_TZ,
  }
  return new Date(fechaYMD + 'T12:00:00').toLocaleDateString('es-CO', { ...defaults, ...opts, timeZone: COL_TZ })
}

/**
 * Retorna la fecha de hoy en Colombia como objeto Date con los campos
 * year, month, day calculados en hora Colombia.
 */
export function ahoraCol(): Date {
  return new Date(Date.now() + COL_OFFSET_MS)
}

/**
 * Retorna "HH:mm" (24h) correspondiente a un ISO string, en hora Colombia.
 * Útil para precargar un <input type="time"> con la hora de entrada actual.
 */
export function horaHHmmCol(iso: string): string {
  const d = new Date(new Date(iso).getTime() + COL_OFFSET_MS)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/**
 * Combina el día calendario (en Colombia) de `fechaOriginalIso` con una
 * nueva hora "HH:mm" (también en Colombia) y devuelve el ISO string UTC
 * resultante, listo para guardar en la base de datos.
 * Ej: corregir la hora de entrada de un registro sin cambiar el día.
 */
export function combinarFechaConHoraCol(fechaOriginalIso: string, horaHHmm: string): string {
  const original = new Date(new Date(fechaOriginalIso).getTime() + COL_OFFSET_MS)
  const [hh, mm] = horaHHmm.split(':').map(Number)
  const combinadoComoUTC = new Date(Date.UTC(
    original.getUTCFullYear(), original.getUTCMonth(), original.getUTCDate(), hh || 0, mm || 0, 0
  ))
  return new Date(combinadoComoUTC.getTime() - COL_OFFSET_MS).toISOString()
}
