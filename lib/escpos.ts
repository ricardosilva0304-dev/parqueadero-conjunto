// ─────────────────────────────────────────────────────────────
// lib/escpos.ts
// Comandos ESC/POS — DigitalPos DIG-D861H — papel 80mm
//
// Fuentes:
//   Font A (normal):     42 chars/línea — encabezado, placa, total
//   Font B (condensada): 56 chars/línea — datos (tipo, visita, fechas)
// ─────────────────────────────────────────────────────────────

import { textoGracia } from './config'

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

const COLS_A = 42   // Font A — encabezado / placa / total
const COLS_B = 56   // Font B — sección de datos (fuente pequeña)

// ─── ENCODING CP858 ───────────────────────────────────────────
function strBytes(s: string): number[] {
    return Array.from(s).map(c => {
        const map: Record<string, number> = {
            'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3,
            'Á': 0x41, 'É': 0x45, 'Í': 0x49, 'Ó': 0x4f, 'Ú': 0x55,
            'ñ': 0xa4, 'Ñ': 0xa5,
            'ü': 0x81, 'Ü': 0x9a,
            '¡': 0xad, '¿': 0xa8, '°': 0xf8,
            '$': 0x24,
        }
        const code = c.charCodeAt(0)
        return map[c] ?? (code < 256 ? code : 0x3f)
    })
}

function pad(s: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
    const str = s.slice(0, width)
    const spaces = width - str.length
    if (align === 'right') return ' '.repeat(spaces) + str
    if (align === 'center') return ' '.repeat(Math.floor(spaces / 2)) + str + ' '.repeat(Math.ceil(spaces / 2))
    return str + ' '.repeat(spaces)
}

/**
 * Fila "Label:   Valor" alineada en `cols` caracteres.
 * Si el valor no cabe en una línea se parte en continuaciones
 * sangradas bajo el valor.
 */
function rowBytes(label: string, value: string, cols = COLS_A): number[] {
    const gap = 1
    const maxV = cols - label.length - gap

    if (value.length <= maxV) {
        const spaces = cols - label.length - value.length
        return strBytes(label + ' '.repeat(spaces) + value + '\n')
    }

    const lines: number[] = []
    const first = value.slice(0, maxV)
    lines.push(...strBytes(label + ' '.repeat(gap) + first + '\n'))

    let rest = value.slice(maxV)
    const indent = ' '.repeat(label.length + gap)
    const wRest = cols - indent.length
    while (rest.length > 0) {
        const chunk = rest.slice(0, wRest)
        lines.push(...strBytes(indent + pad(chunk, wRest, 'right') + '\n'))
        rest = rest.slice(wRest)
    }
    return lines
}

function divider(char = '-', cols = COLS_A): number[] {
    return strBytes(char.repeat(cols) + '\n')
}

// ─── COMANDOS ESC/POS ─────────────────────────────────────────
const CMD_INIT: number[] = [ESC, 0x40]
const CMD_LF: number[] = [LF]
const CMD_CUT: number[] = [GS, 0x56, 0x42, 0x00]

const CMD_LEFT: number[] = [ESC, 0x61, 0x00]
const CMD_CENTER: number[] = [ESC, 0x61, 0x01]
const CMD_RIGHT: number[] = [ESC, 0x61, 0x02]

// Tamaño de fuente (GS !)
const CMD_NORMAL: number[] = [GS, 0x21, 0x00]  // 1×1 Font A
const CMD_DOUBLE_HEIGHT: number[] = [GS, 0x21, 0x01]  // 1×2
const CMD_DOUBLE: number[] = [GS, 0x21, 0x11]  // 2×2
const CMD_TRIPLE: number[] = [GS, 0x21, 0x22]  // 3×3

// Selección de fuente (ESC M)
// Font A: 12×24 puntos → 42 chars/línea en 80mm
// Font B:  9×17 puntos → 56 chars/línea en 80mm  ← más pequeña y compacta
const CMD_FONT_A: number[] = [ESC, 0x4d, 0x00]
const CMD_FONT_B: number[] = [ESC, 0x4d, 0x01]

const CMD_BOLD_ON: number[] = [ESC, 0x45, 0x01]
const CMD_BOLD_OFF: number[] = [ESC, 0x45, 0x00]
const CMD_DENSITY: number[] = [GS, 0x28, 0x45, 0x03, 0x00, 0x02, 0x06, 0x06]

// ─────────────────────────────────────────────────────────────
// FORMATO DE FECHAS
// toLocaleString('es-CO') emite U+202F y U+00A0 que CP858 no tiene
// → trunca la hora. Formateamos manualmente.
// Colombia es UTC-5 fijo; usamos UTC methods para evitar depender
// de la zona horaria del proceso Node/Vercel (que corre en UTC).
// ─────────────────────────────────────────────────────────────
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

function fmtFecha(iso: string): string {
    const d = new Date(new Date(iso).getTime() + COL_OFFSET_MS)
    const dd = String(d.getUTCDate()).padStart(2, '0')
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
    const yyyy = d.getUTCFullYear()
    let h = d.getUTCHours()
    const min = String(d.getUTCMinutes()).padStart(2, '0')
    const ampm = h >= 12 ? 'p.m.' : 'a.m.'
    h = h % 12 || 12
    // "02/06/2026 7:38 p.m." = 21 chars — cabe holgado en Font B
    return `${dd}/${mm}/${yyyy} ${h}:${min} ${ampm}`
}

// Pesos sin Intl.NumberFormat (evita U+FF04 → 'á')
function fmtPesos(n: number): string {
    const miles = Math.round(n).toLocaleString('es-CO').replace(/,/g, '.')
    return '$' + miles
}

/**
 * Extrae solo "Torre X Apto YYY" de un string tipo
 * "T7 Apto 302 - JOSE ARISTIDES RISCANEVO"
 * Patrón: todo hasta el primer " - " o hasta que empiece el nombre.
 */
function soloUbicacion(visita: string): string {
    // Cortar en " - " si existe (separador entre ubicación y nombre)
    const separador = visita.indexOf(' - ')
    if (separador !== -1) return visita.slice(0, separador).trim()
    // Si no hay separador, devolver como está (ya es solo ubicación)
    return visita.trim()
}

// ─────────────────────────────────────────────────────────────
export interface DatosRecibo {
    placa: string
    tipo_vehiculo: string
    visita_a?: string | null
    fecha_entrada: string
    fecha_salida?: string | null
    numero_recibo: number | string
    total: number
    estado_pago?: string
    motivo_pendiente?: string | null
    vigilanteEntrada?: string | null
    vigilanteSalida?: string | null
    nombre_condominio?: string
    nombre_linea2?: string
    nit?: string
    direccion?: string
    email_contacto?: string
    telefono?: string
    mensaje_recibo?: string
    horas_gracia?: number
    electrica_exenta?: boolean
}

export interface OpcionesRecibo {
    /** Ancho del papel: 80 mm (42/56 columnas) o 58 mm (32/42 columnas) */
    ancho_mm?: 58 | 80
}

// ─────────────────────────────────────────────────────────────
export function generarBytesRecibo(d: DatosRecibo, opciones: OpcionesRecibo = {}): Uint8Array {
    const estrecho = opciones.ancho_mm === 58
    const A = estrecho ? 32 : COLS_A   // Font A
    const B = estrecho ? 42 : COLS_B   // Font B
    const bytes: number[] = []
    const push = (...b: number[][]) => b.forEach(a => bytes.push(...a))
    const txt = (s: string) => strBytes(s)

    const nombre1 = d.nombre_condominio ?? 'Agrupacion Residencial'
    const nombre2 = d.nombre_linea2 ?? 'El Parque de las Flores'
    const nit = d.nit ?? '832.011.421-3'
    const dir = d.direccion ?? 'Diagonal 9 # 4B-90 Soacha'
    const email = d.email_contacto ?? 'cr.parquedelasflores@gmail.com'
    const ahoraCol = new Date(Date.now() + COL_OFFSET_MS).toISOString()

    // Visita: solo torre/apto, sin nombre del propietario
    const ubicacion = d.visita_a ? soloUbicacion(d.visita_a) : '-'

    // ── INICIO ───────────────────────────────────────────────────
    push(CMD_INIT, CMD_DENSITY, CMD_FONT_B)

    // ── ENCABEZADO compacto (Font B) ─────────────────────────────
    push(CMD_CENTER, CMD_BOLD_ON)
    push(txt(nombre1 + '\n'))
    push(txt(nombre2 + '\n'))
    push(CMD_BOLD_OFF)
    push(txt('NIT ' + nit + '\n'))
    push(txt(dir + '\n'))
    push(txt(email + '\n'))
    if (d.telefono) push(txt('Tel. ' + d.telefono + '\n'))

    // ── TÍTULO + Nº RECIBO en una línea ──────────────────────────
    push(divider('-', B))
    push(CMD_LEFT)
    // "RECIBO PARQUEADERO  Visitante  #3" todo en una sola línea compacta
    push(CMD_BOLD_ON)
    push(rowBytes('PARQUEADERO VISITANTE', '#' + d.numero_recibo, B))
    push(CMD_BOLD_OFF)
    push(divider('-', B))

    // ── PLACA: DOBLE ancho+alto (2×2) — legible sin ocupar 3 líneas ─
    push(CMD_FONT_A, CMD_CENTER)
    push(txt('PLACA VEHICULO\n'))
    push(CMD_DOUBLE, CMD_BOLD_ON)
    push(txt(d.placa.toUpperCase() + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF)

    // ── DATOS compactos en Font B ─────────────────────────────────
    push(CMD_FONT_B, CMD_LEFT)
    push(divider('-', B))
    push(rowBytes('Tipo:', d.tipo_vehiculo, B))
    push(rowBytes('Visita a:', ubicacion, B))
    // Entrada y salida: fecha completa en una línea (cabe en 56 cols)
    push(rowBytes('Entrada:', fmtFecha(d.fecha_entrada), B))
    push(rowBytes('Salida: ', fmtFecha(d.fecha_salida || ahoraCol), B))

    // Vigilantes en la misma sección, sin divisor extra
    if (d.vigilanteEntrada) push(rowBytes('Vig.entrada:', d.vigilanteEntrada, B))
    if (d.vigilanteSalida) push(rowBytes('Vig.salida: ', d.vigilanteSalida, B))

    // ── TOTAL ────────────────────────────────────────────────────
    push(CMD_FONT_A)
    push(divider('=', A))
    push(CMD_CENTER, CMD_BOLD_ON)
    push(txt('TOTAL A PAGAR\n'))
    push(CMD_BOLD_OFF)

    if (d.total > 0) {
        push(CMD_DOUBLE, CMD_BOLD_ON)
        push(txt(fmtPesos(d.total) + '\n'))
        push(CMD_NORMAL, CMD_BOLD_OFF)
    } else {
        push(CMD_DOUBLE_HEIGHT, CMD_BOLD_ON)
        push(txt('SIN COSTO\n'))
        push(CMD_NORMAL, CMD_BOLD_OFF)
        push(txt(d.electrica_exenta ? '(Vehiculo electrico sin cobro)\n' : `(Primeras ${textoGracia(d.horas_gracia ?? 2)} gratuitas)\n`))
    }

    // ── PAGO PENDIENTE ───────────────────────────────────────────
    if (d.estado_pago === 'pendiente') {
        push(divider('*', A))
        push(CMD_CENTER, CMD_BOLD_ON)
        push(txt('*** PAGO PENDIENTE ***\n'))
        push(CMD_BOLD_OFF)
        if (d.motivo_pendiente) {
            push(CMD_FONT_B, CMD_LEFT)
            push(txt(d.motivo_pendiente + '\n'))
            push(CMD_FONT_A)
        }
        push(divider('*', A))
    }

    // ── PIE compacto ─────────────────────────────────────────────
    push(CMD_FONT_B, CMD_CENTER)
    push(divider('-', B))
    push(txt((d.mensaje_recibo?.trim() || 'Gracias por su visita! Conserve este recibo.').slice(0, B * 2) + '\n'))
    push(CMD_BOLD_ON)
    push(txt(fmtFecha(ahoraCol) + '\n'))
    push(CMD_BOLD_OFF)

    // ── AVANCE Y CORTE ───────────────────────────────────────────
    push([LF, LF, LF])
    push(CMD_CUT)

    return new Uint8Array(bytes)
}