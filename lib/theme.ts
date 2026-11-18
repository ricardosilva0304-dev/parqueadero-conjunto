// ── Tema claro/oscuro (automático según la hora de Colombia, o fijo)  ────
// Las horas de cambio las define el admin en Configuración (tabla `configuracion`,
// columnas tema_oscuro_desde / tema_claro_desde) y valen para todos los usuarios.
// Colombia es UTC-5 fijo (no observa horario de verano), así que calculamos el
// offset a mano y no dependemos de la zona horaria del navegador ni del servidor.

export const COL_OFFSET_MS = -5 * 60 * 60 * 1000
export const TEMA_STORAGE_KEY = 'tema-horario'
const DIA_MS = 24 * 60 * 60 * 1000

// ── Modo del tema ─────────────────────────────────────────────
// 'auto'    → claro/oscuro según las horas configuradas (comportamiento original)
// 'claro'   → siempre claro
// 'oscuro'  → siempre oscuro
// Lo elige el admin en Configuración y vale para todos los usuarios (columna `tema_modo`).
export type ModoTema = 'auto' | 'claro' | 'oscuro'
export const MODO_POR_DEFECTO: ModoTema = 'auto'
export const TEMA_MODO_STORAGE_KEY = 'tema-modo'

export function normalizarModo(valor: unknown): ModoTema {
  return valor === 'claro' || valor === 'oscuro' ? valor : 'auto'
}

// ── Preferencia personal (vigilantes) ─────────────────────────
// Cada usuario sin permisos de admin puede fijar su propio tema en este dispositivo.
// 'claro' / 'oscuro' tienen prioridad sobre el modo general; 'auto' = seguir el modo general.
// Se guarda junto con el id del usuario para que no se aplique a otra persona que inicie
// sesión después en el mismo equipo.
export const TEMA_PERSONAL_STORAGE_KEY = 'tema-personal'
export const EVENTO_TEMA = 'tema-actualizar' // se dispara para que ThemeSync recalcule al instante
export type PreferenciaPersonal = { u: string; m: 'claro' | 'oscuro' }

export function leerPreferenciaPersonal(): PreferenciaPersonal | null {
  try {
    const raw = localStorage.getItem(TEMA_PERSONAL_STORAGE_KEY)
    if (!raw) return null
    const j = JSON.parse(raw)
    if (typeof j?.u === 'string' && (j.m === 'claro' || j.m === 'oscuro')) return { u: j.u, m: j.m }
  } catch { /* localStorage no disponible o valor dañado */ }
  return null
}

/** 'auto' borra la preferencia (vuelve a seguir el modo general). */
export function guardarPreferenciaPersonal(uid: string, modo: ModoTema) {
  try {
    if (modo === 'claro' || modo === 'oscuro') {
      localStorage.setItem(TEMA_PERSONAL_STORAGE_KEY, JSON.stringify({ u: uid, m: modo }))
    } else {
      localStorage.removeItem(TEMA_PERSONAL_STORAGE_KEY)
    }
  } catch { /* noop */ }
}

export function borrarPreferenciaPersonal() {
  try { localStorage.removeItem(TEMA_PERSONAL_STORAGE_KEY) } catch { /* noop */ }
}

/** Horas de cambio, en minutos desde la medianoche (hora Colombia). */
export type HorarioTema = { oscuroDesde: number; claroDesde: number }

export const HORARIO_POR_DEFECTO: HorarioTema = { oscuroDesde: 18 * 60, claroDesde: 6 * 60 }

/** Minutos transcurridos del día actual en Colombia (0–1439). */
export function minutosActualesColombia(ahora: number = Date.now()): number {
  const d = new Date(ahora + COL_OFFSET_MS)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** "18:30" o "18:30:00" → 1110. Devuelve `defecto` si el texto no es válido. */
export function hhmmAMinutos(valor: string | null | undefined, defecto: number): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(valor ?? '')
  if (!m) return defecto
  const h = Number(m[1]), min = Number(m[2])
  return h > 23 || min > 59 ? defecto : h * 60 + min
}

/** 1110 → "18:30" (formato que usa <input type="time">). */
export function minutosAHhmm(minutos: number): string {
  const h = Math.floor(minutos / 60), m = minutos % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** "6:00 p. m." para mostrar al usuario. */
export function minutosATexto12h(minutos: number): string {
  const h = Math.floor(minutos / 60), m = minutos % 60
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'p. m.' : 'a. m.'}`
}

/** true = tema oscuro. Soporta rangos que cruzan la medianoche (18:00 → 06:00). */
export function esTemaOscuro(h: HorarioTema, minutos: number = minutosActualesColombia()): boolean {
  const { oscuroDesde: o, claroDesde: c } = h
  if (o === c) return false // sin rango: siempre claro
  return o > c ? (minutos >= o || minutos < c) : (minutos >= o && minutos < c)
}

/** true = tema oscuro, según el modo elegido (si es 'auto', según el horario). */
export function resolverOscuro(modo: ModoTema, h: HorarioTema, minutos: number = minutosActualesColombia()): boolean {
  if (modo === 'oscuro') return true
  if (modo === 'claro') return false
  return esTemaOscuro(h, minutos)
}

/** Milisegundos hasta el próximo cambio de tema (la próxima hora límite configurada). */
export function msHastaProximoCambio(h: HorarioTema, ahora: number = Date.now()): number {
  const d = new Date(ahora + COL_OFFSET_MS)
  const msDelDia =
    ((d.getUTCHours() * 60 + d.getUTCMinutes()) * 60 + d.getUTCSeconds()) * 1000 + d.getUTCMilliseconds()
  const faltan = [h.oscuroDesde, h.claroDesde].map(min => {
    const diff = min * 60_000 - msDelDia
    return diff <= 0 ? diff + DIA_MS : diff
  })
  return Math.min(...faltan)
}

/** Lee el último horario conocido (así no hay parpadeo antes de consultar Supabase). */
export function leerHorarioGuardado(): HorarioTema {
  try {
    const raw = localStorage.getItem(TEMA_STORAGE_KEY)
    if (raw) {
      const j = JSON.parse(raw)
      if (Number.isFinite(j?.o) && Number.isFinite(j?.c)) return { oscuroDesde: j.o, claroDesde: j.c }
    }
  } catch { /* localStorage no disponible */ }
  return HORARIO_POR_DEFECTO
}

export function guardarHorario(h: HorarioTema) {
  try { localStorage.setItem(TEMA_STORAGE_KEY, JSON.stringify({ o: h.oscuroDesde, c: h.claroDesde })) } catch { /* noop */ }
}

/** Último modo conocido (evita parpadeo antes de consultar Supabase). */
export function leerModoGuardado(): ModoTema {
  try { return normalizarModo(localStorage.getItem(TEMA_MODO_STORAGE_KEY)) } catch { return MODO_POR_DEFECTO }
}

export function guardarModo(modo: ModoTema) {
  try { localStorage.setItem(TEMA_MODO_STORAGE_KEY, modo) } catch { /* noop */ }
}

/** Aplica el tema en <html>: clase `dark`, color-scheme y color de la barra del navegador. */
export function aplicarTema(oscuro: boolean) {
  const el = document.documentElement
  el.classList.toggle('dark', oscuro)
  el.style.colorScheme = oscuro ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0f0b1a' : '#f4f1f9')
}

/**
 * Script que corre en <head> antes de pintar (evita el destello de tema claro).
 * Misma lógica que arriba, en JS plano.
 */
export const SCRIPT_TEMA_INICIAL = `(function(){try{
var o=1080,c=360,md='auto';
var s=localStorage.getItem('${TEMA_STORAGE_KEY}');
if(s){var j=JSON.parse(s);if(isFinite(j.o)&&isFinite(j.c)){o=j.o;c=j.c}}
var q=localStorage.getItem('${TEMA_MODO_STORAGE_KEY}');
if(q==='claro'||q==='oscuro')md=q;
var r=localStorage.getItem('${TEMA_PERSONAL_STORAGE_KEY}');
if(r){var z=JSON.parse(r);if(z&&(z.m==='claro'||z.m==='oscuro'))md=z.m}
var d=new Date(Date.now()-18000000),m=d.getUTCHours()*60+d.getUTCMinutes();
var k=md==='oscuro'?true:md==='claro'?false:(o===c?false:(o>c?(m>=o||m<c):(m>=o&&m<c)));
var e=document.documentElement;e.classList.toggle('dark',k);e.style.colorScheme=k?'dark':'light';
}catch(x){}})();`
