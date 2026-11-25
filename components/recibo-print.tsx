'use client'
// ─────────────────────────────────────────────────────────────
// components/recibo-print.tsx
// Preview visual del recibo (se usa solo para window.print fallback).
// La impresión real va por ESC/POS vía ThermalPrintButton.
// Letra más grande para que sea legible en el fallback también.
// ─────────────────────────────────────────────────────────────
import React from 'react'
import { fmtCol } from '@/lib/utils'
import { useConfig } from '@/lib/config-store'
import { textoGracia } from '@/lib/config'

function fmt(iso: string) {
  return fmtCol(iso, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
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
  telefono?: string | null
  mensaje_recibo?: string | null
  logo_data?: string | null
}

type InfoBasica = Pick<Required<InfoCondominio>, 'nombre_condominio' | 'nombre_linea2' | 'nit' | 'direccion' | 'email_contacto'>

const FALLBACK: InfoBasica = {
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
  const cfg = useConfig()
  if (!data) return null
  const ahora = new Date().toISOString()
  const esPendiente = data.estado_pago === 'pendiente'

  // Primero lo que llegue por props, luego la configuración del admin y por último los valores de siempre
  const info: InfoBasica = {
    nombre_condominio: infoCondominio?.nombre_condominio || cfg.nombre_condominio || FALLBACK.nombre_condominio,
    nombre_linea2: infoCondominio?.nombre_linea2 || cfg.nombre_linea2 || FALLBACK.nombre_linea2,
    nit: infoCondominio?.nit || cfg.nit || FALLBACK.nit,
    direccion: infoCondominio?.direccion || cfg.direccion || FALLBACK.direccion,
    email_contacto: infoCondominio?.email_contacto || cfg.email_contacto || FALLBACK.email_contacto,
  }
  const telefono = infoCondominio?.telefono || cfg.telefono
  const mensaje = infoCondominio?.mensaje_recibo || cfg.mensaje_recibo
  const logo = infoCondominio?.logo_data || cfg.logo_data || '/logo-parque.png'
  const exenta = cfg.electricas_gratis && data.placa?.toUpperCase() === 'ELECTRICA'
  const anchoPagina = cfg.impresion.ancho_mm === 58 ? '58mm' : '80mm'
  const anchoRecibo = cfg.impresion.ancho_mm === 58 ? '50mm' : '72mm'

  return (
    <>
      <style>{`
        /* ── PANTALLA ──────────────────────────────────────────── */
        .recibo-wrap {
          width: ${anchoRecibo};
          margin: 0 auto;
          padding: 4mm 3mm;
          font-family: 'Courier New', Courier, monospace;
          font-size: 9.5pt;
          color: #000;
          background: #fff;
          line-height: 1.5;
          box-sizing: border-box;
        }

        /* ── IMPRESIÓN (fallback navegador) ────────────────────── */
        @media print {
          @page {
            size: ${anchoPagina} auto;
            margin: 0;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: ${anchoPagina} !important;
            background: #fff !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .recibo-wrap {
            width: ${anchoRecibo} !important;
            max-width: ${anchoRecibo} !important;
            margin: 0 auto !important;
            padding: 3mm 3mm 8mm !important;
            font-size: 9.5pt !important;
            line-height: 1.5 !important;
            page-break-inside: avoid;
            overflow: visible !important;
            box-sizing: border-box !important;
          }
          .recibo-placa-value  { font-size: 26pt !important; }
          .recibo-total-value  { font-size: 28pt !important; }
        }

        /* ── COMPONENTES ───────────────────────────────────────── */
        .recibo-hr-dashed {
          border: none; border-top: 1px dashed #000; margin: 7px 0;
        }
        .recibo-hr-solid {
          border: none; border-top: 1.5px solid #000; margin: 7px 0;
        }
        .recibo-center { text-align: center; }
        .recibo-bold   { font-weight: 700; }

        .recibo-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 4px;
          width: 100%;
          margin-bottom: 2px;
        }
        .recibo-label {
          flex-shrink: 0;
          white-space: nowrap;
          font-weight: 700;
        }
        .recibo-valor {
          text-align: right;
          word-break: break-word;
          overflow-wrap: break-word;
          flex: 1;
        }

        /* Placa: borde, fondo blanco, texto grande */
        .recibo-placa-box {
          border: 2px solid #000;
          text-align: center;
          padding: 7px 4px 6px;
          margin: 9px 0;
        }
        .recibo-placa-label {
          font-size: 7.5pt;
          letter-spacing: 2.5px;
          text-transform: uppercase;
          opacity: 0.55;
          display: block;
          margin-bottom: 3px;
        }
        .recibo-placa-value {
          font-size: 30pt;
          font-weight: 900;
          letter-spacing: 4px;
          line-height: 1;
          display: block;
        }

        .recibo-total-label {
          font-size: 8pt;
          letter-spacing: 2px;
          text-transform: uppercase;
          text-align: center;
          margin-top: 10px;
          margin-bottom: 3px;
        }
        .recibo-total-value {
          font-size: 32pt;
          font-weight: 900;
          text-align: center;
          line-height: 1;
          letter-spacing: 1px;
        }

        .recibo-pendiente-box {
          border: 2px solid #000;
          padding: 6px 8px;
          margin: 9px 0;
          text-align: center;
        }

        .recibo-logo-area {
          width: 76px; height: 76px;
          margin: 0 auto 9px;
          display: flex; align-items: center; justify-content: center;
          overflow: hidden;
        }
        .recibo-logo-area img {
          max-width: 100%; max-height: 100%; object-fit: contain;
        }

        .recibo-vigilante-box {
          border: 1px dashed #555;
          padding: 5px 7px;
          margin: 6px 0;
        }
      `}</style>

      <div ref={ref} className="print-only recibo-wrap">

        <LogoRecibo src={logo} />

        {/* ENCABEZADO */}
        <div className="recibo-center">
          <div className="recibo-bold" style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {info.nombre_condominio}
          </div>
          {info.nombre_linea2 && (
            <div className="recibo-bold" style={{ fontSize: '10pt', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
              {info.nombre_linea2}
            </div>
          )}
          {info.nit && <div style={{ fontSize: '8pt', marginTop: '2px' }}>NIT {info.nit}</div>}
          {info.direccion && <div style={{ fontSize: '8pt' }}>{info.direccion}</div>}
          {info.email_contacto && <div style={{ fontSize: '8pt' }}>{info.email_contacto}</div>}
          {telefono && <div style={{ fontSize: '8pt' }}>Tel. {telefono}</div>}
        </div>

        <hr className="recibo-hr-dashed" />

        <div className="recibo-center recibo-bold" style={{ fontSize: '9.5pt', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
          Recibo de Parqueadero
        </div>
        <div style={{ fontSize: '8pt', color: '#444', textAlign: 'center', marginBottom: '4px' }}>
          Visitante
        </div>

        <hr className="recibo-hr-dashed" />

        {/* NÚMERO RECIBO */}
        <div className="recibo-row" style={{ fontSize: '10pt' }}>
          <span className="recibo-label">No. RECIBO</span>
          <span className="recibo-valor">#{data.numero_recibo}</span>
        </div>

        {/* PLACA */}
        <div className="recibo-placa-box">
          <span className="recibo-placa-label">Placa vehículo</span>
          <span className="recibo-placa-value">{data.placa?.toUpperCase() ?? '—'}</span>
        </div>

        <hr className="recibo-hr-dashed" />

        {/* DATOS */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="recibo-row">
            <span className="recibo-label">Tipo:</span>
            <span className="recibo-valor" style={{ textTransform: 'capitalize' }}>{data.tipo_vehiculo}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label">Visita a:</span>
            <span className="recibo-valor">{data.visita_a || '—'}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label">Entrada:</span>
            <span className="recibo-valor">{fmt(data.fecha_entrada)}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-label">Salida:</span>
            <span className="recibo-valor">{fmt(data.fecha_salida || ahora)}</span>
          </div>
        </div>

        {/* VIGILANTES */}
        {(vigilanteEntrada || vigilanteSalida) && (
          <div className="recibo-vigilante-box">
            {vigilanteEntrada && (
              <div className="recibo-row">
                <span className="recibo-label">Vig. entrada:</span>
                <span className="recibo-valor">{vigilanteEntrada}</span>
              </div>
            )}
            {vigilanteSalida && (
              <div className="recibo-row">
                <span className="recibo-label">Vig. salida:</span>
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
            <div className="recibo-total-value" style={{ fontSize: '20pt' }}>Sin costo</div>
            <div style={{ fontSize: '8pt', textAlign: 'center', color: '#555', marginTop: '2px' }}>
              {exenta ? 'Vehículo eléctrico sin cobro' : `Primeras ${textoGracia(cfg.horas_gracia)} gratuitas`}
            </div>
          </>
        )}

        {/* PENDIENTE */}
        {esPendiente && (
          <div className="recibo-pendiente-box" style={{ marginTop: '8px' }}>
            <div className="recibo-bold" style={{ fontSize: '9.5pt', letterSpacing: '1px', textTransform: 'uppercase' }}>
              ⚠ Pago pendiente
            </div>
            {data.motivo_pendiente && (
              <div style={{ fontSize: '8pt', marginTop: '3px', color: '#333' }}>
                {data.motivo_pendiente}
              </div>
            )}
          </div>
        )}

        <hr className="recibo-hr-dashed" />

        {/* PIE */}
        <div className="recibo-center" style={{ fontSize: '8pt', color: '#444', lineHeight: '1.6' }}>
          {mensaje ? <div>{mensaje}</div> : (<>
            <div>¡Gracias por su visita!</div>
            <div>Conserve este recibo para cualquier reclamo.</div>
          </>)}
          <div style={{ marginTop: '4px', color: '#000', fontWeight: 700 }}>{fmt(ahora)}</div>
        </div>

        <div style={{ height: '12mm' }} />
      </div>
    </>
  )
})

ReciboPrint.displayName = 'ReciboPrint'