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

export const ReciboPrint = React.forwardRef(({
  data, total, vigilanteEntrada, vigilanteSalida
}: {
  data: any
  total: number
  vigilanteEntrada?: string | null
  vigilanteSalida?: string | null
}, ref: any) => {
  if (!data) return null
  const ahora = new Date().toISOString()
  const esPendiente = data.estado_pago === 'pendiente'

  return (
    <>
      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 0; }
          body { margin: 0; }
          .recibo-wrap {
            width: 80mm !important;
            margin: 0 !important;
            padding: 6mm 5mm !important;
            font-family: 'Courier New', Courier, monospace !important;
            font-size: 9pt !important;
            color: #000 !important;
            background: #fff !important;
          }
        }
        .recibo-wrap {
          width: 302px;
          margin: 0 auto;
          padding: 20px 18px;
          font-family: 'Courier New', Courier, monospace;
          font-size: 10px;
          color: #000;
          background: #fff;
          line-height: 1.45;
        }
        .recibo-hr-dashed { border: none; border-top: 1px dashed #000; margin: 8px 0; }
        .recibo-hr-solid  { border: none; border-top: 1px solid  #000; margin: 8px 0; }
        .recibo-center { text-align: center; }
        .recibo-bold   { font-weight: 700; }
        .recibo-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 4px;
        }
        .recibo-row span:last-child {
          text-align: right;
          flex-shrink: 0;
          max-width: 58%;
          word-break: break-word;
        }
        .recibo-placa-box {
          background: #000;
          color: #fff;
          text-align: center;
          padding: 8px 4px 6px;
          margin: 8px 0;
          border-radius: 2px;
        }
        .recibo-placa-label {
          font-size: 7px;
          letter-spacing: 2px;
          text-transform: uppercase;
          opacity: 0.7;
          display: block;
          margin-bottom: 2px;
        }
        .recibo-placa-value {
          font-size: 28px;
          font-weight: 900;
          letter-spacing: 4px;
          line-height: 1;
          display: block;
        }
        .recibo-total-label {
          font-size: 8px;
          letter-spacing: 2px;
          text-transform: uppercase;
          text-align: center;
          margin-top: 10px;
          margin-bottom: 2px;
        }
        .recibo-total-value {
          font-size: 30px;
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
          width: 90px;
          height: 90px;
          margin: 0 auto 10px;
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
          background: #f5f5f5;
          border: 1px dashed #ccc;
          padding: 5px 6px;
          margin: 6px 0;
          font-size: 8px;
        }
      `}</style>

      <div ref={ref} className="print-only recibo-wrap">

        <LogoRecibo src="/logo-parque.png" />

        {/* ENCABEZADO */}
        <div className="recibo-center">
          <div className="recibo-bold" style={{ fontSize: '10px', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            Agrupación Residencial
          </div>
          <div className="recibo-bold" style={{ fontSize: '11px', letterSpacing: '0.3px', textTransform: 'uppercase' }}>
            El Parque de las Flores
          </div>
          <div style={{ fontSize: '8px', marginTop: '3px' }}>NIT 832.011.421-3</div>
          <div style={{ fontSize: '8px' }}>Diagonal 9 # 4B - 90 Soacha, Cundinamarca</div>
          <div style={{ fontSize: '8px' }}>cr.parquedelasflores@gmail.com</div>
        </div>

        <hr className="recibo-hr-dashed" />

        <div className="recibo-center recibo-bold" style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
          Recibo de Parqueadero
        </div>
        <div style={{ fontSize: '8px', color: '#444', textAlign: 'center', marginBottom: '4px' }}>
          Visitante
        </div>

        <hr className="recibo-hr-dashed" />

        {/* NÚMERO RECIBO */}
        <div className="recibo-row recibo-bold" style={{ fontSize: '10px', marginBottom: '2px' }}>
          <span>No. RECIBO</span>
          <span>#{data.numero_recibo}</span>
        </div>

        {/* PLACA */}
        <div className="recibo-placa-box">
          <span className="recibo-placa-label">Placa vehículo</span>
          <span className="recibo-placa-value">{data.placa.toUpperCase()}</span>
        </div>

        <hr className="recibo-hr-dashed" />

        {/* DATOS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div className="recibo-row">
            <span className="recibo-bold">Tipo:</span>
            <span style={{ textTransform: 'capitalize' }}>{data.tipo_vehiculo}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-bold">Visita a:</span>
            <span>{data.visita_a || '—'}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-bold">Entrada:</span>
            <span>{fmt(data.fecha_entrada)}</span>
          </div>
          <div className="recibo-row">
            <span className="recibo-bold">Salida:</span>
            <span>{fmt(ahora)}</span>
          </div>
        </div>

        {/* VIGILANTES */}
        {(vigilanteEntrada || vigilanteSalida) && (
          <div className="recibo-vigilante-box">
            {vigilanteEntrada && (
              <div className="recibo-row">
                <span className="recibo-bold">Vig. entrada:</span>
                <span>{vigilanteEntrada}</span>
              </div>
            )}
            {vigilanteSalida && (
              <div className="recibo-row">
                <span className="recibo-bold">Vig. salida:</span>
                <span>{vigilanteSalida}</span>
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
            <div className="recibo-total-value" style={{ fontSize: '20px', letterSpacing: '0' }}>Sin costo</div>
            <div style={{ fontSize: '7.5px', textAlign: 'center', color: '#555', marginTop: '2px' }}>
              Primeras 2 horas gratuitas
            </div>
          </>
        )}

        {/* PENDIENTE */}
        {esPendiente && (
          <div className="recibo-pendiente-box" style={{ marginTop: '8px' }}>
            <div className="recibo-bold" style={{ fontSize: '8px', letterSpacing: '1px', textTransform: 'uppercase' }}>
              ⚠ Pago pendiente
            </div>
            {data.motivo_pendiente && (
              <div style={{ fontSize: '7.5px', marginTop: '3px', color: '#333' }}>
                {data.motivo_pendiente}
              </div>
            )}
          </div>
        )}

        <hr className="recibo-hr-dashed" />

        {/* PIE */}
        <div className="recibo-center" style={{ fontSize: '7.5px', color: '#444', lineHeight: '1.6' }}>
          <div>¡Gracias por su visita!</div>
          <div>Conserve este recibo para cualquier reclamo.</div>
          <div style={{ marginTop: '4px', color: '#000', fontWeight: 700 }}>{fmt(ahora)}</div>
        </div>

        <div style={{ height: '16px' }} />
      </div>
    </>
  )
})

ReciboPrint.displayName = 'ReciboPrint'