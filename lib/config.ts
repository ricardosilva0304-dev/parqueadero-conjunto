// Configuración general de la aplicación (tabla `configuracion`, fila id=1).
// Se comparte entre cliente y servidor: tipos, valores por defecto, normalización,
// cálculo de cobro, permisos del vigilante y reglas de alertas.
// NO poner esto en archivos 'use server' (solo permiten exportar funciones async).

// ── Permisos del rol vigilante ─────────────────────────────────
export type ClavePermiso =
  | 'ver_historial' | 'ver_reportes' | 'ver_pagos' | 'ver_accesos_qr' | 'ver_propietarios' | 'ver_vehiculos'
  | 'marcar_pagado' | 'editar_registros' | 'eliminar_registros' | 'editar_propietarios' | 'gestionar_vehiculos'

export const PERMISOS: { clave: ClavePermiso; grupo: 'ver' | 'accion'; label: string; desc: string; defecto: boolean }[] = [
  { clave: 'ver_historial', grupo: 'ver', label: 'Historial', desc: 'Ver las salidas registradas', defecto: true },
  { clave: 'ver_reportes', grupo: 'ver', label: 'Reportes', desc: 'Ver ingresos, gráficas y exportar CSV', defecto: true },
  { clave: 'ver_pagos', grupo: 'ver', label: 'Pagos pendientes', desc: 'Ver las cuentas por cobrar', defecto: true },
  { clave: 'ver_accesos_qr', grupo: 'ver', label: 'Accesos QR', desc: 'Ver el registro de entradas y salidas de propietarios', defecto: true },
  { clave: 'ver_propietarios', grupo: 'ver', label: 'Propietarios', desc: 'Ver el directorio de apartamentos', defecto: true },
  { clave: 'ver_vehiculos', grupo: 'ver', label: 'Vehículos', desc: 'Ver los vehículos registrados y sus QR', defecto: true },
  { clave: 'marcar_pagado', grupo: 'accion', label: 'Marcar pagos como pagados', desc: 'Registrar el cobro de un pago pendiente', defecto: true },
  { clave: 'editar_registros', grupo: 'accion', label: 'Corregir registros activos', desc: 'Cambiar placa, tipo o destino de un vehículo adentro', defecto: false },
  { clave: 'eliminar_registros', grupo: 'accion', label: 'Eliminar registros', desc: 'Borrar entradas o salidas registradas por error', defecto: false },
  { clave: 'editar_propietarios', grupo: 'accion', label: 'Editar propietarios', desc: 'Crear o modificar titulares y familiares', defecto: false },
  { clave: 'gestionar_vehiculos', grupo: 'accion', label: 'Gestionar vehículos y QR', desc: 'Registrar, editar o eliminar vehículos de propietarios', defecto: false },
]

export type PermisosVigilante = Record<ClavePermiso, boolean>

export function permisosPorDefecto(): PermisosVigilante {
  return Object.fromEntries(PERMISOS.map(p => [p.clave, p.defecto])) as PermisosVigilante
}

/** Mezcla lo guardado con los valores por defecto (admin siempre puede todo). */
export function normalizarPermisos(raw: any): PermisosVigilante {
  const base = permisosPorDefecto()
  const guardado = raw?.vigilante
  if (guardado && typeof guardado === 'object') {
    for (const p of PERMISOS) if (typeof guardado[p.clave] === 'boolean') base[p.clave] = guardado[p.clave]
  }
  return base
}

/** Sección (ruta) → permiso que la habilita para el vigilante */
export const PERMISO_DE_RUTA: Record<string, ClavePermiso> = {
  '/historial': 'ver_historial',
  '/reportes': 'ver_reportes',
  '/pagos-pendientes': 'ver_pagos',
  '/accesos-qr': 'ver_accesos_qr',
  '/residentes': 'ver_propietarios',
  '/vehiculos': 'ver_vehiculos',
}

// ── Alertas ────────────────────────────────────────────────────
export type ReglasAlertas = {
  tiempo_prolongado: { activa: boolean; horas: number }
  pago_atrasado: { activa: boolean; dias: number }
  capacidad: { activa: boolean; porcentaje: number }
}
export const ALERTAS_POR_DEFECTO: ReglasAlertas = {
  tiempo_prolongado: { activa: true, horas: 12 },
  pago_atrasado: { activa: true, dias: 7 },
  capacidad: { activa: true, porcentaje: 90 },
}
const num = (v: any, def: number, min: number, max: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def
}
export function normalizarAlertas(raw: any): ReglasAlertas {
  const d = ALERTAS_POR_DEFECTO
  return {
    tiempo_prolongado: { activa: raw?.tiempo_prolongado?.activa ?? d.tiempo_prolongado.activa, horas: num(raw?.tiempo_prolongado?.horas, d.tiempo_prolongado.horas, 1, 240) },
    pago_atrasado: { activa: raw?.pago_atrasado?.activa ?? d.pago_atrasado.activa, dias: num(raw?.pago_atrasado?.dias, d.pago_atrasado.dias, 1, 365) },
    capacidad: { activa: raw?.capacidad?.activa ?? d.capacidad.activa, porcentaje: num(raw?.capacidad?.porcentaje, d.capacidad.porcentaje, 1, 100) },
  }
}

// ── Seguridad ──────────────────────────────────────────────────
export type ConfigSeguridad = { max_intentos: number; bloqueo_minutos: number; inactividad_minutos: number }
export const SEGURIDAD_POR_DEFECTO: ConfigSeguridad = { max_intentos: 5, bloqueo_minutos: 15, inactividad_minutos: 0 }
export function normalizarSeguridad(raw: any): ConfigSeguridad {
  const d = SEGURIDAD_POR_DEFECTO
  return {
    max_intentos: num(raw?.max_intentos, d.max_intentos, 3, 20),
    bloqueo_minutos: num(raw?.bloqueo_minutos, d.bloqueo_minutos, 1, 1440),
    inactividad_minutos: num(raw?.inactividad_minutos, d.inactividad_minutos, 0, 720),
  }
}

// ── Impresión ──────────────────────────────────────────────────
export type ConfigImpresion = { ancho_mm: 58 | 80; copias: number; auto_imprimir_salida: boolean; impresora: string }
export const IMPRESION_POR_DEFECTO: ConfigImpresion = { ancho_mm: 80, copias: 1, auto_imprimir_salida: false, impresora: '' }
export function normalizarImpresion(raw: any): ConfigImpresion {
  const d = IMPRESION_POR_DEFECTO
  return {
    ancho_mm: raw?.ancho_mm === 58 ? 58 : 80,
    copias: num(raw?.copias, d.copias, 1, 5),
    auto_imprimir_salida: raw?.auto_imprimir_salida === true,
    impresora: typeof raw?.impresora === 'string' ? raw.impresora.slice(0, 120) : '',
  }
}

// ── Capacidad (cupos para visitantes) ──────────────────────────
export type ConfigCapacidad = { cupos_carros: number | null; cupos_motos: number | null; bloquear: boolean }
export const CAPACIDAD_POR_DEFECTO: ConfigCapacidad = { cupos_carros: null, cupos_motos: null, bloquear: false }
export function normalizarCapacidad(raw: any): ConfigCapacidad {
  const cupo = (v: any) => (v === null || v === undefined || v === '' ? null : num(v, 0, 0, 9999))
  return { cupos_carros: cupo(raw?.cupos_carros), cupos_motos: cupo(raw?.cupos_motos), bloquear: raw?.bloquear === true }
}

// ── Configuración completa ─────────────────────────────────────
export type ConfigApp = {
  tarifa_carro: number
  tarifa_moto: number
  horas_gracia: number
  intervalo_cobro: number
  tope_diario: number | null
  redondeo: number
  electricas_gratis: boolean
  nombre_condominio: string | null
  nombre_linea2: string | null
  nit: string | null
  direccion: string | null
  telefono: string | null
  email_contacto: string | null
  mensaje_recibo: string | null
  logo_data: string | null
  permisos: PermisosVigilante
  alertas: ReglasAlertas
  seguridad: ConfigSeguridad
  impresion: ConfigImpresion
  capacidad: ConfigCapacidad
  color_marca: string
  tema_modo: 'auto' | 'claro' | 'oscuro'
  tema_oscuro_desde: string | null
  tema_claro_desde: string | null
}

export function normalizarConfig(row: any): ConfigApp {
  return {
    tarifa_carro: Number.isFinite(Number(row?.tarifa_carro)) ? Number(row.tarifa_carro) : 5000,
    tarifa_moto: Number.isFinite(Number(row?.tarifa_moto)) ? Number(row.tarifa_moto) : 2000,
    horas_gracia: num(row?.horas_gracia, 2, 0, 72),
    intervalo_cobro: num(row?.intervalo_cobro, 12, 1, 168),
    tope_diario: row?.tope_diario == null ? null : num(row.tope_diario, 0, 0, 10_000_000),
    redondeo: num(row?.redondeo, 0, 0, 100_000),
    electricas_gratis: row?.electricas_gratis === true,
    nombre_condominio: row?.nombre_condominio ?? null,
    nombre_linea2: row?.nombre_linea2 ?? null,
    nit: row?.nit ?? null,
    direccion: row?.direccion ?? null,
    telefono: row?.telefono ?? null,
    email_contacto: row?.email_contacto ?? null,
    mensaje_recibo: row?.mensaje_recibo ?? null,
    logo_data: row?.logo_data ?? null,
    permisos: normalizarPermisos(row?.permisos),
    alertas: normalizarAlertas(row?.alertas),
    seguridad: normalizarSeguridad(row?.seguridad),
    impresion: normalizarImpresion(row?.impresion),
    capacidad: normalizarCapacidad(row?.capacidad),
    color_marca: typeof row?.color_marca === 'string' ? row.color_marca : 'cian',
    tema_modo: row?.tema_modo === 'claro' || row?.tema_modo === 'oscuro' ? row.tema_modo : 'auto',
    tema_oscuro_desde: row?.tema_oscuro_desde ?? null,
    tema_claro_desde: row?.tema_claro_desde ?? null,
  }
}

// ── Cobro ──────────────────────────────────────────────────────
export type ParametrosCobro = Pick<ConfigApp,
  'tarifa_carro' | 'tarifa_moto' | 'horas_gracia' | 'intervalo_cobro' | 'tope_diario' | 'redondeo' | 'electricas_gratis'>

export type ResultadoCobro = {
  total: number
  mins: number
  bloques: number
  tarifa: number
  exento: boolean          // eléctrica sin cobro por configuración
  conTope: boolean         // el tope diario recortó el total
}

/**
 * Misma regla de siempre (pasadas las horas de gracia se cobra un bloque por cada
 * `intervalo_cobro` horas o fracción), más: tope diario, redondeo y eléctricas gratis.
 * Con la configuración por defecto da exactamente el mismo resultado que antes.
 */
export function calcularCobro(
  cfg: ParametrosCobro,
  entradaISO: string,
  tipo: string | null | undefined,
  placa?: string | null,
  finISO?: string,
): ResultadoCobro {
  const fin = finISO ? new Date(finISO).getTime() : Date.now()
  const mins = Math.max(0, Math.floor((fin - new Date(entradaISO).getTime()) / 60000))
  const horas = mins / 60
  const tarifa = tipo?.toLowerCase() === 'moto' ? cfg.tarifa_moto : cfg.tarifa_carro
  const exento = cfg.electricas_gratis && placa?.toUpperCase() === 'ELECTRICA'

  let bloques = 0
  let total = 0
  let conTope = false
  if (!exento && horas > cfg.horas_gracia) {
    bloques = Math.ceil(horas / cfg.intervalo_cobro)
    total = bloques * tarifa
    if (cfg.tope_diario && cfg.tope_diario > 0) {
      const tope = cfg.tope_diario * Math.max(1, Math.ceil(horas / 24))
      if (total > tope) { total = tope; conTope = true }
    }
    if (cfg.redondeo > 1) total = Math.ceil(total / cfg.redondeo) * cfg.redondeo
  }
  return { total, mins, bloques, tarifa, exento, conTope }
}

/** "2 horas", "1 hora", "30 minutos" para textos como "primeras X gratuitas" */
export function textoGracia(horas: number): string {
  if (horas <= 0) return 'sin tiempo gratuito'
  return `${horas} hora${horas === 1 ? '' : 's'}`
}
