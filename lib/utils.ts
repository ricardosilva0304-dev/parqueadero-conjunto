import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ── Zona horaria Colombia (UTC-5) ─────────────────────────────
// Colombia no observa horario de verano, siempre es UTC-5.
// Usamos offset fijo en vez de Intl.DateTimeFormat para no depender
// del soporte de la zona 'America/Bogota' en el entorno de Vercel.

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