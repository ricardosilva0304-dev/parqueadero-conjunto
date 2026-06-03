'use client'
import React from 'react'

function fmt(iso: string) {
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  })
}
function fmtPesos(n: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', maximumFractionDigits: 0
  }).format(n)
}

function LogoRecibo({ src }: { src: string }) {
  const [visible, setVisible] = React.useState(true)
  if (!visible) return null
  return (
    <div className="recibo-logo-area">
      <img src={src} alt="Logo" onError={() => setVisible(false)} />
    </div>
  )
}

export type InfoCondominio = {
  nombre_condominio?: string | null
  nombre_linea2?: string | null
  nit?: string | null
  direccion?: string | null
  email_contacto?: string | null
}

const FALLBACK: Required<InfoCondominio> = {
  nombre_condominio: 'Agrupación Residencial',
  nombre_linea2: 'El Parque de las Flores',
  nit: '832.011.421-3',
  direccion: 'Diagonal 9 # 4B - 90 Soacha, Cundinamarca',
  email_contacto: 'cr.parquedelasflores@gmail.com',
}

export const ReciboPrint = React.forwardRef(({
  data, total, vigilanteEntrada, vigilanteSalida, infoCondominio
}: {
  data: any
  total: number
  vigilanteEntrada?: string | null
  vigilanteSalida?: string | null
  infoCondominio?: InfoCondominio
}, ref: any) => {
  if (!data) return null
  const ahora = new Date().toISOString()
  const esPendiente = data.estado_pago === 'pendiente'

  const info: Required<InfoCondominio> = {
    nombre_condominio: infoCondominio?.nombre_condominio || FALLBACK.nombre_condominio,
    nombre_linea2: infoCondominio?.nombre_linea2 || FALLBACK.nombre_linea2,
    nit: infoCondominio?.nit || FALLBACK.nit,
    direccion: infoCondominio?.direccion || FALLBACK.direccion,
    email_contacto: infoCondominio?.email_contacto || FALLBACK.email_contacto,
  }

  return (
    <>
      <style>{`
        /* ── PANTALLA (preview oculto) ─────────────────────────── */
        .recibo-wrap {
          width: 72mm;
          margin: 0 auto;
          padding: 4mm 2mm;
          font-family: 'Courier New', Courier, monospace;
          font-size: 8pt;
          color: #000;
          background: #fff;
          line-height: 1.45;
          box-sizing: border-box;
        }

        /* ── IMPRESIÓN ─────────────────────────────────────────── */
        @media print {
          @page {
            /* Papel térmico 80mm — ancho fijo, alto automático */
            size: 80mm auto;
            margin: 0;
          }

          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 80mm !important;
            background: #fff !important;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .recibo-wrap {
            /*
             * 80mm de papel, impresora térmica deja ~4mm de margen mecánico
             * a cada lado → área imprimible = 72mm.
             * Usamos padding lateral 0 y dejamos que el contenido ocupe los 72mm.
             */
            width: 72mm !important;
            max-width: 72mm !important;
            margin: 0 auto !important;
            padding: 3mm 3mm 6mm !important;
            font-size: 8pt !important;
            line-height: 1.45 !important;
            page-break-inside: avoid;
            overflow: visible !important;
            box-sizing: border-box !important;
          }

          /* Fuentes puntuales para elementos grandes */
          .recibo-placa-label  { font-size: 7pt  !important; }
          .recibo-placa-value  { font-size: 22pt !important; }
          .recibo-total-label  { font-size: 7pt  !important; }
          .recibo-total-value  { font-size: 24pt !important; }
          .recibo-vigilante-box{ font-size: 7pt  !important; }
        }

        /* ── COMPONENTES ───────────────────────────────────────── */
        .recibo-hr-dashed {
          border: none;
          border-top: 1px dashed #000;
          margin: 6px 0;
        }
        .recibo-hr-solid {
          border: none;
          border-top: 1px solid #000;
          margin: 6px 0;
        }
        .recibo-center { text-align: center; }
        .recibo-bold   { font-weight: 700; }

        /*
         * Fila label/valor: el label NO shrinkea, el valor ocupa
         * el resto y puede hacer word-wrap. Sin max-width fijo para
         * evitar cortes a la derecha.
         */
        .recibo-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 4px;
          width: 100%;
        }
        .recibo-row .recibo-label {
          flex-shrink: 0;
          white-space: nowrap;
        }
        .recibo-row .recibo-valor {
          text-align: right;
          word-break: break-word;
          overflow-wrap: break-word;
          flex: 1;
        }

        /*
         * PLACA: borde negro, fondo blanco, texto negro grande.
         * Fondo negro en térmica → gris sucio; borde es más limpio.
         */
        .recibo-placa-box {
          border: 2px solid #000;
          text-align: center;
          padding: 6px 4px 5px;
          margin: 8px 0;
        }
        .recibo-placa-label {
          font-size: 7px;
          letter-spacing: 2px;
          text-transform: uppercase;
          opacity: 0.6;
          display: block;
          margin-bottom: 2px;
        }
        .recibo-placa-value {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: 4px;
          line-height: 1;
          display: block;
        }

        .recibo-total-label {
          font-size: 7px;
          letter-spacing: 2px;
          text-transform: uppercase;
          text-align: center;
          margin-top: 10px;
          margin-bottom: 2px;
        }
        .recibo-total-value {
          font-size: 28px;
          font-weight: 900;
          text-align: center;
          line-height: 1;
          letter-spacing: 1px;
        }

        .recibo-pendiente-box {
          border: 1.5px solid #000;
          padding: 5px 6px;
          margin: 8px 0;
          text-align: center;
        }

        .recibo-logo-area {
          width: 80px;
          height: 80px;
          margin: 0 auto 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .recibo-logo-area img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .recibo-vigilante-box {
          border: 1px dashed #555;
          padding: 5px 6px;
          margin: 6px 0;
          font-size: 7px;
        }
      `}</style>

      <div ref={ref} className="print-only recibo-wrap">

        <LogoRecibo src="/logo-parque.png" />

        {/* ENCABEZADO */}
        <div className="recibo-center">
          <div className="recibo-bold" style={{ fontSize: '8pt', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            {info.nombre_condominio}
          </div>
          {info.nombre_linea2 && (
            <div className="recibo-bold" style={{ fontSize: '9pt', letterSpacing: '0.3px', textTransform: 'uppercase' }}>
              {info.nombre_linea2}
            </div>
          )}
          {info.nit && (
            <div style={{ fontSize: '7pt', marginTop: '2px' }}>NIT {info.nit}</div>
          )}
          {info.direccion && (
            <div style={{ fontSize: '7pt' }}>{info.direccion}</div>
          )}
          {info.email_contacto && (
            <div style={{ fontSize: '7pt' }}>{info.email_contacto}</div>
          )}
        </div>

        <hr className="recibo-hr-dashed" />

        <div className="recibo-center recibo-bold" style={{ fontSize: '8pt', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
          Recibo de Parqueadero
        </div>
        <div style={{ fontSize: '7pt', color: '#444', textAlign: 'center', marginBottom: '3px' }}>
          Visitante
        </div>

        <hr className="recibo-hr-dashed" />

        {/* NÚMERO RECIBO */}
        <div className="recibo-row recibo-bold" style={{ fontSize: '8pt', marginBottom: '2px' }}>
          <span className="recibo-label">No. RECIBO</span>
          <span className="recibo-valor">#{data.numero_recibo}</span>
        </div>

        {/* PLACA — borde negro, fondo blanco */}
        <div className="recibo-placa-box">
          <span className="recibo-placa-label">Placa vehículo</span>
          <span className="recibo-placa-value">{data.placa?.toUpperCase() ?? '—'}</span>
        </div>

        <hr className="recibo-hr-dashed" />

        {/* DATOS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div className="recibo-row">
            <span className="recibo-label recibo-bold">Tipo:</span>
            <span className="recibo-valor" style={{ textTransform: 'capitalize' }}>{data.tipo_vehiculo}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label recibo-bold">Visita a:</span>
            <span className="recibo-valor">{data.visita_a || '—'}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label recibo-bold">Entrada:</span>
            <span className="recibo-valor">{fmt(data.fecha_entrada)}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label recibo-bold">Salida:</span>
            <span className="recibo-valor">{fmt(data.fecha_salida || ahora)}</span>
          </div>
        </div>

        {/* VIGILANTES */}
        {(vigilanteEntrada || vigilanteSalida) && (
          <div className="recibo-vigilante-box">
            {vigilanteEntrada && (
              <div className="recibo-row">
                <span className="recibo-label recibo-bold">Vig. entrada:</span>
                <span className="recibo-valor">{vigilanteEntrada}</span>
              </div>
            )}
            {vigilanteSalida && (
              <div className="recibo-row">
                <span className="recibo-label recibo-bold">Vig. salida:</span>
                <span className="recibo-valor">{vigilanteSalida}</span>
              </div>
            )}
          </div>
        )}

        <hr className="recibo-hr-solid" />

        {/* TOTAL */}
        {total > 0 ? (
          <>
            <div className="recibo-total-label">Total a pagar</div>
            <div className="recibo-total-value">{fmtPesos(total)}</div>
          </>
        ) : (
          <>
            <div className="recibo-total-label">Total a pagar</div>
            <div className="recibo-total-value" style={{ fontSize: '18pt' }}>Sin costo</div>
            <div style={{ fontSize: '7pt', textAlign: 'center', color: '#555', marginTop: '2px' }}>
              Primeras 2 horas gratuitas
            </div>
          </>
        )}

        {/* PENDIENTE */}
        {esPendiente && (
          <div className="recibo-pendiente-box" style={{ marginTop: '6px' }}>
            <div className="recibo-bold" style={{ fontSize: '8pt', letterSpacing: '1px', textTransform: 'uppercase' }}>
              ⚠ Pago pendiente
            </div>
            {data.motivo_pendiente && (
              <div style={{ fontSize: '7pt', marginTop: '2px', color: '#333' }}>
                {data.motivo_pendiente}
              </div>
            )}
          </div>
        )}

        <hr className="recibo-hr-dashed" />

        {/* PIE */}
        <div className="recibo-center" style={{ fontSize: '7pt', color: '#444', lineHeight: '1.5' }}>
          <div>¡Gracias por su visita!</div>
          <div>Conserve este recibo para cualquier reclamo.</div>
          <div style={{ marginTop: '3px', color: '#000', fontWeight: 700 }}>{fmt(ahora)}</div>
        </div>

        <div style={{ height: '10mm' }} />
      </div>
    </>
  )
})

ReciboPrint.displayName = 'ReciboPrint'