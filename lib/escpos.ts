// ─────────────────────────────────────────────────────────────
// lib/escpos.ts
// Comandos ESC/POS para impresora térmica DigitalPos DIG-D861H
// Papel 80mm · área imprimible ≈ 72mm · 42 chars por línea
// ─────────────────────────────────────────────────────────────

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

const COLS = 42

// ─────────────────────────────────────────────────────────────
// ENCODING
// La impresora usa CP858 (variante de CP850 para Europa occidental).
// Los caracteres acentuados tienen posiciones distintas a UTF-8.
// El símbolo $ es 0x24 — NO usar Intl.NumberFormat con currency: 'COP'
// porque en algunas builds de V8 produce el carácter Unicode $  (U+FF04)
// o genera prefijos extra; en su lugar construimos el string manualmente.
// ─────────────────────────────────────────────────────────────

/** Convierte string UTF-8 → bytes CP858 */
function strBytes(s: string): number[] {
    return Array.from(s).map(c => {
        // CP858: mapa de caracteres especiales usados en recibos colombianos
        const map: Record<string, number> = {
            // Vocales minúsculas con tilde → CP858
            'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3,
            // Vocales mayúsculas con tilde → ASCII simple (sin tilde)
            // CP858 no tiene Á/É/Í/Ó/Ú en posición usable; se simplifican
            'Á': 0x41, 'É': 0x45, 'Í': 0x49, 'Ó': 0x4f, 'Ú': 0x55,
            // Eñe
            'ñ': 0xa4, 'Ñ': 0xa5,
            // Otros
            'ü': 0x81, 'Ü': 0x9a,
            '¡': 0xad, '¿': 0xa8, '°': 0xf8,
            // CRÍTICO: signo peso colombiano — usar $ ASCII estándar
            // Intl.NumberFormat en algunos entornos emite U+FF04 ($ fullwidth)
            // que en CP858 no existe → la impresora lo imprime como 'á' (0xa0).
            // Nunca llega aquí si usamos fmtPesos() que ya usa '$' literal.
            '$': 0x24,
        }
        const code = c.charCodeAt(0)
        return map[c] ?? (code < 256 ? code : 0x3f) // '?' para no soportados
    })
}

/** Pad/trunca a width chars */
function pad(s: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
    const str = s.slice(0, width)
    const spaces = width - str.length
    if (align === 'right') return ' '.repeat(spaces) + str
    if (align === 'center') return ' '.repeat(Math.floor(spaces / 2)) + str + ' '.repeat(Math.ceil(spaces / 2))
    return str + ' '.repeat(spaces)
}

/**
 * Fila label-valor en una sola línea.
 * Si el VALOR es demasiado largo se parte en líneas extra sangradas a la derecha.
 * El LABEL siempre queda en la primera línea.
 */
function rowBytes(label: string, value: string, cols = COLS): number[] {
    const gap = 1                           // espacio mínimo entre label y valor
    const maxV = cols - label.length - gap   // chars disponibles para el valor

    if (value.length <= maxV) {
        // Todo cabe en una línea
        const spaces = cols - label.length - value.length
        return strBytes(label + ' '.repeat(spaces) + value + '\n')
    }

    // Primera línea: label + primer trozo del valor (alineado a la derecha)
    const lines: number[] = []
    const first = value.slice(0, maxV)
    lines.push(...strBytes(label + ' '.repeat(cols - label.length - first.length) + first + '\n'))

    // Líneas de continuación: sangradas debajo del valor (sin repetir el label)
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

/** Línea de separación */
function divider(char = '-', cols = COLS): number[] {
    return strBytes(char.repeat(cols) + '\n')
}

// ─── COMANDOS ESC/POS ─────────────────────────────────────────
const CMD_INIT: number[] = [ESC, 0x40]
const CMD_LF: number[] = [LF]
const CMD_CUT: number[] = [GS, 0x56, 0x42, 0x00]   // corte parcial

const CMD_LEFT: number[] = [ESC, 0x61, 0x00]
const CMD_CENTER: number[] = [ESC, 0x61, 0x01]
const CMD_RIGHT: number[] = [ESC, 0x61, 0x02]

const CMD_NORMAL: number[] = [GS, 0x21, 0x00]  // 1×1
const CMD_DOUBLE_HEIGHT: number[] = [GS, 0x21, 0x01]  // 1×2 alto
const CMD_DOUBLE: number[] = [GS, 0x21, 0x11]  // 2×2
const CMD_TRIPLE: number[] = [GS, 0x21, 0x22]  // 3×3 — placa y total

const CMD_BOLD_ON: number[] = [ESC, 0x45, 0x01]
const CMD_BOLD_OFF: number[] = [ESC, 0x45, 0x00]
const CMD_DENSITY: number[] = [GS, 0x28, 0x45, 0x03, 0x00, 0x02, 0x06, 0x06]

// ─────────────────────────────────────────────────────────────
// HELPERS DE FORMATO
// ─────────────────────────────────────────────────────────────

/**
 * Formatea fecha ISO → "02/06/2026, 07:38 p. m."
 *
 * Problema original: toLocaleString('es-CO') en el entorno V8 de Next.js
 * produce "02/06/2026, 07:38\u202fp.\u00a0m." con espacios de no-separación
 * (U+202F, U+00A0) que en CP858 no existen → la impresora los trunca o
 * los convierte en caracteres basura, cortando la hora.
 *
 * Solución: formatear manualmente con valores numéricos directos.
 */
function fmtFecha(iso: string): string {
    const d = new Date(iso)
    const dd = String(d.getDate()).padStart(2, '0')
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const yyyy = d.getFullYear()
    let h = d.getHours()
    const min = String(d.getMinutes()).padStart(2, '0')
    const ampm = h >= 12 ? 'p.m.' : 'a.m.'
    h = h % 12 || 12
    return `${dd}/${mm}/${yyyy} ${h}:${min} ${ampm}`
    // Resultado: "02/06/2026 7:38 p.m." — 20 chars, sin caracteres especiales
}

/**
 * Formatea pesos colombianos → "$15.000"
 *
 * NO usar Intl.NumberFormat con style:'currency' y currency:'COP' porque
 * en V8 de Node/Edge emite el signo $ como U+FF04 ($ fullwidth) que en
 * CP858 → byte 0xa0 → la impresora imprime 'á'.
 * Construimos el string manualmente con $ ASCII (0x24).
 */
function fmtPesos(n: number): string {
    // Separador de miles con punto (estilo Colombia)
    const miles = Math.round(n).toLocaleString('es-CO').replace(/,/g, '.')
    return '$' + miles
}

// ─────────────────────────────────────────────────────────────
// INTERFAZ PÚBLICA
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
}

// ─────────────────────────────────────────────────────────────
// GENERADOR PRINCIPAL
// ─────────────────────────────────────────────────────────────

export function generarBytesRecibo(d: DatosRecibo): Uint8Array {
    const bytes: number[] = []
    const push = (...b: number[][]) => b.forEach(a => bytes.push(...a))
    const txt = (s: string) => strBytes(s)

    const nombre1 = d.nombre_condominio ?? 'Agrupacion Residencial'
    const nombre2 = d.nombre_linea2 ?? 'El Parque de las Flores'
    const nit = d.nit ?? '832.011.421-3'
    const dir = d.direccion ?? 'Diagonal 9 # 4B-90 Soacha'
    const email = d.email_contacto ?? 'cr.parquedelasflores@gmail.com'
    const ahora = new Date().toISOString()

    // ── INICIO ───────────────────────────────────────────────────
    push(CMD_INIT, CMD_DENSITY)

    // ── ENCABEZADO ───────────────────────────────────────────────
    push(CMD_CENTER, CMD_BOLD_ON, CMD_DOUBLE_HEIGHT)
    push(txt(nombre1 + '\n'))
    push(txt(nombre2 + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF, CMD_CENTER)
    push(txt('NIT ' + nit + '\n'))
    push(txt(dir + '\n'))
    push(txt(email + '\n'))
    push(CMD_LF)

    push(CMD_CENTER, CMD_BOLD_ON)
    push(txt('RECIBO DE PARQUEADERO\n'))
    push(CMD_BOLD_OFF)
    push(txt('Visitante\n'))

    // ── NÚMERO DE RECIBO ─────────────────────────────────────────
    push(CMD_LEFT)
    push(divider('-'))
    // Número en doble altura, todo en una línea usando rowBytes
    // para que quede alineado label izquierda / valor derecha
    push(CMD_BOLD_ON, CMD_DOUBLE_HEIGHT)
    push(rowBytes('No. RECIBO', '#' + d.numero_recibo))
    push(CMD_NORMAL, CMD_BOLD_OFF)
    push(divider('-'))

    // ── PLACA ─────────────────────────────────────────────────────
    push(CMD_CENTER)
    push(txt('PLACA VEHICULO\n'))
    push(CMD_TRIPLE, CMD_BOLD_ON)
    push(txt(d.placa.toUpperCase() + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF)
    push(divider('-'))

    // ── DATOS ────────────────────────────────────────────────────
    push(CMD_LEFT)
    // Tipo en una sola fila (rowBytes garantiza label + valor en la misma línea)
    push(rowBytes('Tipo:', d.tipo_vehiculo))
    push(rowBytes('Visita a:', d.visita_a || '-'))
    push(rowBytes('Entrada:', fmtFecha(d.fecha_entrada)))
    push(rowBytes('Salida:', fmtFecha(d.fecha_salida || ahora)))

    // ── VIGILANTES ───────────────────────────────────────────────
    if (d.vigilanteEntrada || d.vigilanteSalida) {
        push(divider('.'))
        if (d.vigilanteEntrada) push(rowBytes('Vig. entrada:', d.vigilanteEntrada))
        if (d.vigilanteSalida) push(rowBytes('Vig. salida:', d.vigilanteSalida))
    }

    push(divider('='))

    // ── TOTAL ────────────────────────────────────────────────────
    push(CMD_CENTER, CMD_BOLD_ON)
    push(txt('TOTAL A PAGAR\n'))
    push(CMD_BOLD_OFF)

    if (d.total > 0) {
        push(CMD_TRIPLE, CMD_BOLD_ON)
        push(txt(fmtPesos(d.total) + '\n'))
        push(CMD_NORMAL, CMD_BOLD_OFF)
    } else {
        push(CMD_DOUBLE, CMD_BOLD_ON)
        push(txt('SIN COSTO\n'))
        push(CMD_NORMAL, CMD_BOLD_OFF)
        push(txt('Primeras 2 horas gratuitas\n'))
    }

    // ── PAGO PENDIENTE ───────────────────────────────────────────
    if (d.estado_pago === 'pendiente') {
        push(CMD_LF)
        push(divider('*'))
        push(CMD_CENTER, CMD_BOLD_ON)
        push(txt('*** PAGO PENDIENTE ***\n'))
        push(CMD_BOLD_OFF)
        if (d.motivo_pendiente) {
            push(CMD_LEFT)
            push(txt(d.motivo_pendiente + '\n'))
        }
        push(divider('*'))
    }

    // ── PIE ──────────────────────────────────────────────────────
    push(divider('-'))
    push(CMD_CENTER)
    push(txt('Gracias por su visita!\n'))
    push(txt('Conserve este recibo.\n'))
    push(CMD_LF)
    push(CMD_BOLD_ON)
    push(txt(fmtFecha(ahora) + '\n'))
    push(CMD_BOLD_OFF)

    // ── AVANCE Y CORTE ───────────────────────────────────────────
    push([LF, LF, LF, LF])
    push(CMD_CUT)

    return new Uint8Array(bytes)
}