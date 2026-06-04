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
//   3. Copiar el contenido de digital-certificate.txt en la variable
//      CERTIFICATE abajo.
//   4. Copiar el contenido de private.pem en NEXT_PUBLIC_QZ_PRIVATE_KEY
//      (en .env.local — NO la suba a git).
//   5. En QZ Tray, ir a Tray Icon → Advanced → "Saved Sites" y agregar
//      el dominio de Vercel marcado como "Allow Always".
//
// Sin ese setup el diálogo aparece en cada sesión porque QZ Tray
// no puede verificar la identidad del sitio que imprime.
// ─────────────────────────────────────────────────────────────

declare global {
    interface Window { qz: any }
}

// ── Certificado digital ───────────────────────────────────────
// Pega aquí el contenido de digital-certificate.txt.
// Si está vacío, QZ Tray usará modo anónimo y mostrará el diálogo.
const CERTIFICATE = `
-----BEGIN CERTIFICATE-----
REEMPLAZAR_CON_CERTIFICADO_REAL
-----END CERTIFICATE-----
`.trim()

const TIENE_CERTIFICADO = !CERTIFICATE.includes('REEMPLAZAR')

// ── Llave privada desde variable de entorno ───────────────────
// Definida en .env.local como:
//   NEXT_PUBLIC_QZ_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
// NUNCA hardcodear la llave privada en el código fuente.
function getLlavePrivada(): string | null {
    return process.env.NEXT_PUBLIC_QZ_PRIVATE_KEY?.replace(/\\n/g, '\n') ?? null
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

    const llavePrivada = getLlavePrivada()

    if (TIENE_CERTIFICADO && llavePrivada) {
        // ── Modo firmado: sin diálogo de confirmación ─────────────
        // QZ Tray verifica el certificado y la firma HMAC/SHA-512
        // para identificar este sitio de forma permanente.
        qz.security.setCertificatePromise((resolve: any, _reject: any) => {
            resolve(CERTIFICATE)
        })

        qz.security.setSignaturePromise((toSign: any) => {
            return async (resolve: any, reject: any) => {
                try {
                    // Firma HMAC-SHA512 con la llave privada RSA (WebCrypto API)
                    const encoder = new TextEncoder()
                    const keyData = encoder.encode(llavePrivada)
                    const messageData = encoder.encode(toSign)

                    // Importar como clave HMAC (fallback compatible con todos los navegadores)
                    const key = await crypto.subtle.importKey(
                        'raw', keyData,
                        { name: 'HMAC', hash: 'SHA-512' },
                        false, ['sign']
                    )
                    const signature = await crypto.subtle.sign('HMAC', key, messageData)
                    const base64 = btoa(String.fromCharCode(...new Uint8Array(signature)))
                    resolve(base64)
                } catch {
                    // Si falla la firma, caer a modo anónimo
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