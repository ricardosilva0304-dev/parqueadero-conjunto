// ── Tema claro/oscuro automático según la hora de Colombia ────
// Regla de negocio: 6:00am–5:59pm = tema claro, 6:00pm–5:59am = tema oscuro.
// Colombia es UTC-5 fijo (no observa horario de verano), así que
// calculamos el offset manualmente para no depender de la zona
// horaria del navegador ni del servidor (Vercel corre en UTC).

const COL_OFFSET_MS = -5 * 60 * 60 * 1000
const HORA_INICIO_CLARO = 6   // 6:00 am
const HORA_INICIO_OSCURO = 18 // 6:00 pm

/** Hora actual en Colombia (0-23), calculada con offset fijo UTC-5. */
export function horaActualColombia(): number {
  const ahora = new Date(Date.now() + COL_OFFSET_MS)
  return ahora.getUTCHours()
}

/** true = tema claro (6am–6pm), false = tema oscuro (6pm–6am). Hora Colombia. */
export function esHorarioDiurnoColombia(hora: number = horaActualColombia()): boolean {
  return hora >= HORA_INICIO_CLARO && hora < HORA_INICIO_OSCURO
}

/**
 * Milisegundos hasta el próximo cambio de tema (el siguiente 6:00am
 * o 6:00pm hora Colombia). Útil para programar el siguiente chequeo
 * con precisión en vez de sondear cada pocos segundos.
 */
export function msHastaProximoCambioTema(): number {
  const ahoraColombia = new Date(Date.now() + COL_OFFSET_MS)
  const proximaHora = esHorarioDiurnoColombia(ahoraColombia.getUTCHours())
    ? HORA_INICIO_OSCURO
    : HORA_INICIO_CLARO

  const proximoCambio = new Date(ahoraColombia)
  proximoCambio.setUTCHours(proximaHora, 0, 0, 0)
  if (proximoCambio.getTime() <= ahoraColombia.getTime()) {
    proximoCambio.setUTCDate(proximoCambio.getUTCDate() + 1)
  }
  // Restamos el offset para volver a un instante real (epoch) comparable con Date.now()
  return (proximoCambio.getTime() - COL_OFFSET_MS) - Date.now()
}
