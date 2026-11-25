// Turnos de los vigilantes (hora de Colombia). Sirven para sugerir quién está de turno
// ahora, porque los tres comparten el mismo usuario y deben elegir su nombre al registrar.

export type VigilanteTurno = {
  id: string
  nombre: string
  activo?: boolean
  turno_inicio?: string | null   // 'HH:MM' o 'HH:MM:SS'
  turno_fin?: string | null
  dias_turno?: number[] | null   // 0 = domingo … 6 = sábado; vacío = todos los días
}

const aMinutos = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

function ahoraCol() {
  const d = new Date(Date.now() - 5 * 3600 * 1000) // Colombia = UTC-5, sin horario de verano
  return { dia: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

export function enTurno(v: VigilanteTurno, ahora = ahoraCol()): boolean {
  if (!v.turno_inicio || !v.turno_fin) return false
  const ini = aMinutos(v.turno_inicio), fin = aMinutos(v.turno_fin)
  if (ini === fin) return false
  const dias = v.dias_turno && v.dias_turno.length ? v.dias_turno : [0, 1, 2, 3, 4, 5, 6]
  if (ini < fin) return dias.includes(ahora.dia) && ahora.min >= ini && ahora.min < fin
  // Turno nocturno (cruza la medianoche): la noche cuenta para el día en que empezó
  if (ahora.min >= ini) return dias.includes(ahora.dia)
  if (ahora.min < fin) return dias.includes((ahora.dia + 6) % 7)
  return false
}

/** Id del vigilante a preseleccionar, según la preferencia del dispositivo ('' = que elija) */
export function vigilanteSugerido(vigs: VigilanteTurno[], pref: string): string {
  if (pref === 'ninguno') return ''
  if (pref !== 'turno') return vigs.some(v => v.id === pref) ? pref : ''
  return vigs.find(v => v.activo !== false && enTurno(v))?.id ?? ''
}

export const DIAS_CORTOS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
export const DIAS_LARGOS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
export const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '')
