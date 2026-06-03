// ─────────────────────────────────────────────────────────────
// lib/qztray.ts
// Conexión con QZ Tray para imprimir ESC/POS desde el navegador.
//
// QZ Tray es un programa gratuito que se instala en el PC de la
// portería. Expone un WebSocket en ws://localhost:8182 que permite
// enviar comandos nativos a cualquier impresora conectada.
//
// Instalación: https://qz.io/download/
// ─────────────────────────────────────────────────────────────

declare global {
    interface Window {
        qz: any
    }
}

let qzLoaded = false

/** Carga el script qz-tray.js desde el CDN de QZ */
async function cargarQZ(): Promise<void> {
    if (qzLoaded || (typeof window !== 'undefined' && window.qz)) {
        qzLoaded = true
        return
    }
    return new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = 'https://cdn.jsdelivr.net/npm/qz-tray@2.2.4/qz-tray.js'
        script.onload = () => { qzLoaded = true; resolve() }
        script.onerror = () => reject(new Error('No se pudo cargar QZ Tray'))
        document.head.appendChild(script)
    })
}

/** Conecta a QZ Tray (si no está ya conectado) */
async function conectar(): Promise<void> {
    await cargarQZ()
    const qz = window.qz
    if (qz.websocket.isActive()) return

    // ── Sin certificado firmado (modo red local / desarrollo) ──
    // En QZ Tray 2.2.x los callbacks reciben (resolve, reject) en ese orden.
    // setCertificatePromise: resolver con cadena vacía = sin certificado
    qz.security.setCertificatePromise((resolve: any, _reject: any) => {
        resolve('')
    })
    // setSignaturePromise: resolver con cadena vacía = sin firma
    // QZ Tray aceptará la conexión mostrando un diálogo de "sitio no verificado"
    // → el vigilante debe hacer clic en "Permitir" (solo la primera vez).
    qz.security.setSignaturePromise((_toSign: any) => {
        return Promise.resolve('')
    })

    await qz.websocket.connect({ retries: 2, delay: 1 })
}

/** Desconecta QZ Tray si está activo */
export async function desconectarQZ(): Promise<void> {
    if (typeof window === 'undefined' || !window.qz) return
    if (window.qz.websocket.isActive()) {
        await window.qz.websocket.disconnect()
    }
}

/** Verifica si QZ Tray está instalado y corriendo */
export async function verificarQZ(): Promise<boolean> {
    try {
        await conectar()
        return true
    } catch {
        return false
    }
}

/** Obtiene la lista de impresoras disponibles */
export async function obtenerImpresoras(): Promise<string[]> {
    await conectar()
    const lista = await window.qz.printers.find()
    return Array.isArray(lista) ? lista : [lista]
}

/**
 * Imprime bytes ESC/POS en la impresora indicada.
 * Si no se especifica impresora, usa la predeterminada del sistema.
 */
export async function imprimirEscPos(
    bytes: Uint8Array,
    impresora?: string
): Promise<void> {
    await conectar()
    const qz = window.qz

    // Configuración de la impresora
    const config = qz.configs.create(impresora || null, {
        raw: true,          // modo RAW — mandamos bytes ESC/POS directamente
        copies: 1,
        colorType: 'blackwhite',
        duplex: false,
    })

    // Convertir Uint8Array a array de números para QZ
    const data = [{
        type: 'raw',
        format: 'command',
        data: Array.from(bytes),
    }]

    await qz.print(config, data)
}

/**
 * Función principal: conecta, imprime y listo.
 * Lanza Error con mensaje amigable si QZ Tray no está corriendo.
 */
export async function imprimirRecibo(
    bytes: Uint8Array,
    impresora?: string
): Promise<void> {
    try {
        await imprimirEscPos(bytes, impresora)
    } catch (err: any) {
        // Error de conexión → QZ Tray no está instalado/corriendo
        if (err?.message?.includes('connect') || err?.message?.includes('websocket')) {
            throw new Error(
                'QZ Tray no está corriendo.\n' +
                'Asegúrate de que QZ Tray esté instalado y abierto en este computador.\n' +
                'Descárgalo en: qz.io'
            )
        }
        throw err
    }
} 