// ─────────────────────────────────────────────────────────────
// lib/qztray.ts
// Conexión con QZ Tray para imprimir ESC/POS desde el navegador.
//
// SETUP REQUERIDO (una sola vez por PC de portería):
//
//   1. Instalar QZ Tray: https://qz.io/download/
//   2. Generar llaves RSA para eliminar el diálogo "Allow/Deny":
//
//      openssl req -x509 -newkey rsa:2048 -keyout private.pem \
//        -out digital-certificate.txt -days 3650 -nodes -subj "/CN=Parqueadero"
//
//   3. Copiar el contenido de digital-certificate.txt (es PÚBLICO) en la
//      variable CERTIFICATE abajo, o en NEXT_PUBLIC_QZ_CERTIFICATE.
//   4. Copiar el contenido de private.pem en la variable QZ_PRIVATE_KEY
//      (SIN el prefijo NEXT_PUBLIC_, en .env.local y en Vercel — NO la suba
//      a git). La llave vive solo en el servidor: la firma la hace la ruta
//      /api/qz/sign y el navegador nunca ve la llave.
//   5. En QZ Tray, ir a Tray Icon → Advanced → "Saved Sites" y agregar
//      el dominio de Vercel marcado como "Allow Always".
//
// Sin ese setup el diálogo aparece en cada sesión porque QZ Tray
// no puede verificar la identidad del sitio que imprime.
// ─────────────────────────────────────────────────────────────

declare global {
    interface Window { qz: any }
}

// ── Certificado digital (público) ─────────────────────────────
// Pega aquí el contenido de digital-certificate.txt, o defínelo en la variable
// de entorno NEXT_PUBLIC_QZ_CERTIFICATE (con \n en lugar de saltos de línea).
// Si está vacío, QZ Tray usará modo anónimo y mostrará el diálogo.
const CERTIFICATE = (process.env.NEXT_PUBLIC_QZ_CERTIFICATE?.replace(/\\n/g, '\n') ?? `
-----BEGIN CERTIFICATE-----
REEMPLAZAR_CON_CERTIFICADO_REAL
-----END CERTIFICATE-----
`).trim()

const TIENE_CERTIFICADO = !CERTIFICATE.includes('REEMPLAZAR')

// La llave privada NO está en este archivo ni en el navegador: la firma se
// pide al servidor (POST /api/qz/sign), que exige sesión iniciada.
async function firmarEnServidor(mensaje: string): Promise<string> {
    const res = await fetch('/api/qz/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: mensaje }),
    })
    if (!res.ok) throw new Error('No se pudo firmar')
    const { signature } = await res.json()
    return signature as string
}

// ─────────────────────────────────────────────────────────────

let qzLoaded = false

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

async function conectar(): Promise<void> {
    await cargarQZ()
    const qz = window.qz
    if (qz.websocket.isActive()) return

    qz.api.setPromiseType((resolver: any) => new Promise(resolver))

    if (TIENE_CERTIFICADO) {
        // ── Modo firmado: sin diálogo de confirmación ─────────────
        // QZ Tray verifica el certificado y la firma RSA-SHA512 (hecha en el
        // servidor con la llave privada) para identificar este sitio.
        qz.security.setCertificatePromise((resolve: any, _reject: any) => {
            resolve(CERTIFICATE)
        })
        qz.security.setSignatureAlgorithm('SHA512')

        qz.security.setSignaturePromise((toSign: any) => {
            return async (resolve: any, _reject: any) => {
                try {
                    resolve(await firmarEnServidor(toSign))
                } catch {
                    // Si falla la firma, caer a modo anónimo (QZ mostrará el diálogo)
                    resolve()
                }
            }
        })
    } else {
        // ── Modo anónimo (sin certificado configurado) ────────────
        // QZ Tray mostrará el diálogo "Allow/Deny" hasta que se
        // configure el certificado según las instrucciones arriba.
        qz.security.setCertificatePromise((resolve: any) => resolve())
        qz.security.setSignaturePromise((_toSign: any) => (resolve: any) => resolve())
    }

    await qz.websocket.connect({ retries: 2, delay: 1 })
}

export async function desconectarQZ(): Promise<void> {
    if (typeof window === 'undefined' || !window.qz) return
    if (window.qz.websocket.isActive()) {
        await window.qz.websocket.disconnect()
    }
}

export async function verificarQZ(): Promise<boolean> {
    try {
        await conectar()
        return true
    } catch {
        return false
    }
}

export async function obtenerImpresoras(): Promise<string[]> {
    await conectar()
    const lista = await window.qz.printers.find()
    return Array.isArray(lista) ? lista : [lista]
}

/**
 * Imprime bytes ESC/POS.
 * Si no se especifica impresora, busca la primera disponible
 * (evita el error "A printer must be specified").
 */
export async function imprimirEscPos(
    bytes: Uint8Array,
    impresora?: string
): Promise<void> {
    await conectar()
    const qz = window.qz

    // ── FIX: resolver la impresora antes de crear la config ───────
    // qz.configs.create(null) lanza "A printer must be specified"
    // en muchos sistemas. Obtener la lista y usar la primera disponible.
    let nombreImpresora = impresora
    if (!nombreImpresora) {
        try {
            const predeterminada = await qz.printers.getDefault()
            nombreImpresora = predeterminada || undefined
        } catch {
            // getDefault() puede fallar en algunos sistemas — buscar manualmente
        }
    }
    if (!nombreImpresora) {
        const lista = await obtenerImpresoras()
        if (lista.length === 0) throw new Error('No se encontró ninguna impresora instalada.')
        // Preferir la primera que tenga "thermal", "pos", "80mm" o "DIG" en el nombre
        const palabrasClave = ['thermal', 'pos', '80', 'dig', 'receipt', 'recibo', 'epson', 'star']
        const candidata = lista.find(n =>
            palabrasClave.some(k => n.toLowerCase().includes(k))
        )
        nombreImpresora = candidata ?? lista[0]
    }

    const config = qz.configs.create(nombreImpresora, {
        raw: true,
        copies: 1,
        colorType: 'blackwhite',
        duplex: false,
    })

    // Convertir Uint8Array → base64 para envío binario correcto.
    // format: 'command' con array de números imprime los números como texto.
    // format: 'base64' envía los bytes ESC/POS reales a la impresora.
    // Usar reduce en lugar de spread para evitar stack overflow en recibos largos.
    const base64 = btoa(bytes.reduce((acc, b) => acc + String.fromCharCode(b), ''))
    const data = [{
        type: 'raw',
        format: 'base64',
        data: base64,
    }]

    await qz.print(config, data)
}

export async function imprimirRecibo(
    bytes: Uint8Array,
    impresora?: string
): Promise<void> {
    try {
        await imprimirEscPos(bytes, impresora)
    } catch (err: any) {
        if (err?.message?.includes('connect') || err?.message?.includes('websocket') || err?.message?.includes('Unable to establish')) {
            throw new Error(
                'QZ Tray no está corriendo.\n' +
                'Asegúrate de que QZ Tray esté instalado y abierto en este computador.\n' +
                'Descárgalo en: qz.io'
            )
        }
        throw err
    }
}