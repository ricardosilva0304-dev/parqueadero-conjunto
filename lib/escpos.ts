// ─────────────────────────────────────────────────────────────
// lib/escpos.ts
// Comandos ESC/POS para impresora térmica DigitalPos DIG-D861H
// Papel 80mm · área imprimible ≈ 72mm · 42 chars por línea
// ─────────────────────────────────────────────────────────────

// Constantes de control
const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a
const NUL = 0x00

// Ancho del papel en caracteres (fuente normal = 42, doble = 21)
const COLS = 42

/** Convierte string a array de bytes (Latin-1 / CP437) */
function strBytes(s: string): number[] {
    return Array.from(s).map(c => {
        const code = c.charCodeAt(0)
        // Mapa básico de caracteres especiales españoles → CP858/CP1252
        const map: Record<string, number> = {
            'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3,
            'Á': 0x41, 'É': 0x45, 'Í': 0x49, 'Ó': 0x4f, 'Ú': 0x55,
            'ñ': 0xa4, 'Ñ': 0xa5, 'ü': 0x81, 'Ü': 0x9a,
            '¡': 0xad, '¿': 0xa8, '°': 0xf8,
        }
        return map[c] ?? (code < 256 ? code : 0x3f) // '?' para no soportados
    })
}

/** Llena o trunca un string a exactamente `width` chars */
function pad(s: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
    const str = s.slice(0, width)
    const spaces = width - str.length
    if (align === 'right') return ' '.repeat(spaces) + str
    if (align === 'center') return ' '.repeat(Math.floor(spaces / 2)) + str + ' '.repeat(Math.ceil(spaces / 2))
    return str + ' '.repeat(spaces)
}

/** Línea con label a la izquierda y valor a la derecha */
function rowBytes(label: string, value: string, cols = COLS): number[] {
    const maxVal = cols - label.length - 1
    // Si el valor cabe en una línea
    if (value.length <= maxVal) {
        return strBytes(label + ' '.repeat(cols - label.length - value.length) + value + '\n')
    }
    // Si no cabe: primera línea con lo que quepa, resto en líneas sangradas
    const lines: number[] = []
    const firstPart = value.slice(0, maxVal)
    lines.push(...strBytes(label + ' '.repeat(cols - label.length - firstPart.length) + firstPart + '\n'))
    let rest = value.slice(maxVal)
    const indent = ' '.repeat(label.length + 1)
    while (rest.length > 0) {
        const chunk = rest.slice(0, cols - indent.length)
        lines.push(...strBytes(indent + pad(chunk, cols - indent.length, 'right') + '\n'))
        rest = rest.slice(chunk.length)
    }
    return lines
}

/** Línea de separación */
function divider(char = '-', cols = COLS): number[] {
    return strBytes(char.repeat(cols) + '\n')
}

// ─── INICIALIZACIÓN ───────────────────────────────────────────
const CMD_INIT: number[] = [ESC, 0x40]                   // ESC @ — reset
const CMD_LF: number[] = [LF]
const CMD_CUT: number[] = [GS, 0x56, 0x42, 0x00]       // Corte parcial

// ─── ALINEACIÓN ──────────────────────────────────────────────
const CMD_LEFT: number[] = [ESC, 0x61, 0x00]
const CMD_CENTER: number[] = [ESC, 0x61, 0x01]
const CMD_RIGHT: number[] = [ESC, 0x61, 0x02]

// ─── TAMAÑO DE FUENTE ────────────────────────────────────────
const CMD_NORMAL: number[] = [GS, 0x21, 0x00] // 1x1
const CMD_DOUBLE_HEIGHT: number[] = [GS, 0x21, 0x01] // 1x2
const CMD_DOUBLE_WIDTH: number[] = [GS, 0x21, 0x10] // 2x1
const CMD_DOUBLE: number[] = [GS, 0x21, 0x11] // 2x2
const CMD_TRIPLE: number[] = [GS, 0x21, 0x22] // 3x3 — para placa

// ─── NEGRITA ─────────────────────────────────────────────────
const CMD_BOLD_ON: number[] = [ESC, 0x45, 0x01]
const CMD_BOLD_OFF: number[] = [ESC, 0x45, 0x00]

// ─── DENSIDAD MÁXIMA ─────────────────────────────────────────
// GS ( E — ajuste de energía de impresión (algunos modelos)
const CMD_DENSITY: number[] = [GS, 0x28, 0x45, 0x03, 0x00, 0x02, 0x06, 0x06]

// ─── LOGO (modo imagen de bits simplificado) ──────────────────
// No enviamos imagen por ahora — muy complejo sin canvas server-side.
// En su lugar ponemos el nombre textual centrado con doble altura.

// ─────────────────────────────────────────────────────────────
// FUNCIÓN PRINCIPAL — genera el array de bytes completo del recibo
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
    // Info del conjunto
    nombre_condominio?: string
    nombre_linea2?: string
    nit?: string
    direccion?: string
    email_contacto?: string
}

function fmtFecha(iso: string): string {
    return new Date(iso).toLocaleString('es-CO', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true,
    })
}

function fmtPesos(n: number): string {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency', currency: 'COP', maximumFractionDigits: 0,
    }).format(n)
}

export function generarBytesRecibo(d: DatosRecibo): Uint8Array {
    const bytes: number[] = []
    const push = (...b: number[][]) => b.forEach(a => bytes.push(...a))
    const txt = (s: string) => strBytes(s)

    const nombre1 = d.nombre_condominio ?? 'Agrupacion Residencial'
    const nombre2 = d.nombre_linea2 ?? 'El Parque de las Flores'
    const nit = d.nit ?? '832.011.421-3'
    const dir = d.direccion ?? 'Diagonal 9 # 4B - 90 Soacha, Cund.'
    const email = d.email_contacto ?? 'cr.parquedelasflores@gmail.com'
    const ahora = new Date().toISOString()

    // ── INICIO ───────────────────────────────────────────────────
    push(CMD_INIT, CMD_DENSITY)

    // ── ENCABEZADO ───────────────────────────────────────────────
    push(CMD_CENTER, CMD_BOLD_ON, CMD_DOUBLE_HEIGHT)
    push(txt(nombre1 + '\n'))
    push(txt(nombre2 + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF)
    push(CMD_CENTER)
    push(txt('NIT ' + nit + '\n'))
    push(txt(dir + '\n'))
    push(txt(email + '\n'))
    push(CMD_LF)

    push(CMD_CENTER, CMD_BOLD_ON)
    push(txt('RECIBO DE PARQUEADERO\n'))
    push(CMD_BOLD_OFF)
    push(txt('Visitante\n'))

    // ── SEPARADOR ────────────────────────────────────────────────
    push(CMD_LEFT)
    push(divider('-'))

    // ── NÚMERO DE RECIBO ─────────────────────────────────────────
    push(CMD_LEFT, CMD_BOLD_ON, CMD_DOUBLE_HEIGHT)
    push(txt('No. RECIBO'))
    push(CMD_RIGHT)
    push(txt('#' + d.numero_recibo + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF)

    push(divider('-'))

    // ── PLACA ─────────────────────────────────────────────────────
    // Triple tamaño centrado — el dato más importante del recibo
    push(CMD_CENTER)
    push(txt('PLACA VEHICULO\n'))
    push(CMD_TRIPLE, CMD_BOLD_ON)
    push(txt(d.placa.toUpperCase() + '\n'))
    push(CMD_NORMAL, CMD_BOLD_OFF)

    push(divider('-'))

    // ── DATOS ────────────────────────────────────────────────────
    push(CMD_LEFT)
    push(rowBytes('Tipo:', d.tipo_vehiculo))
    push(rowBytes('Visita a:', d.visita_a || '—'))
    push(rowBytes('Entrada:', fmtFecha(d.fecha_entrada)))
    push(rowBytes('Salida:', fmtFecha(d.fecha_salida || ahora)))

    // ── VIGILANTES ───────────────────────────────────────────────
    if (d.vigilanteEntrada || d.vigilanteSalida) {
        push(divider('·'))
        if (d.vigilanteEntrada) push(rowBytes('Vig. entrada:', d.vigilanteEntrada))
        if (d.vigilanteSalida) push(rowBytes('Vig. salida:', d.vigilanteSalida))
    }

    push(divider('='))

    // ── TOTAL ────────────────────────────────────────────────────
    push(CMD_CENTER)
    push(CMD_BOLD_ON)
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

    // ── PENDIENTE ────────────────────────────────────────────────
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

    push(divider('-'))

    // ── PIE ──────────────────────────────────────────────────────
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