'use client'
import React from 'react'

export const ReciboPrint = React.forwardRef(({ data, total }: any, ref: any) => {
  if (!data) return null;

  return (
    <div ref={ref} className="print-only p-4 w-[80mm] mx-auto text-black font-sans">
      <div className="text-center border-b-2 border-dashed pb-4 mb-4">
        <h1 className="text-2xl font-black uppercase">Parqueadero Pro</h1>
        <p className="text-sm">Conjunto Residencial</p>
        <p className="text-xs">NIT: 900.xxx.xxx-x</p>
      </div>

      <div className="space-y-2 mb-4">
        <div className="flex justify-between text-lg">
          <span className="font-bold">RECIBO NO:</span>
          <span className="font-black">#{data.numero_recibo}</span>
        </div>
        <div className="text-center py-2 bg-black text-white my-2">
          <p className="text-sm">PLACA VEHÍCULO</p>
          <p className="text-4xl font-black leading-none">{data.placa.toUpperCase()}</p>
        </div>
      </div>

      <div className="text-[12px] space-y-1 border-b border-dashed pb-4">
        <p className="flex justify-between"><span>ENTRADA:</span> <span>{new Date(data.fecha_entrada).toLocaleString()}</span></p>
        <p className="flex justify-between"><span>SALIDA:</span> <span>{new Date().toLocaleString()}</span></p>
        <p className="flex justify-between"><span>VISITA A:</span> <span>{data.visita_a}</span></p>
        <p className="flex justify-between"><span>TIPO:</span> <span>{data.tipo_vehiculo}</span></p>
      </div>

      <div className="py-6 text-center">
        <p className="text-sm font-bold uppercase">Total a Pagar</p>
        <p className="text-5xl font-black">${total.toLocaleString()}</p>
      </div>

      <div className="text-center text-[10px] pt-4 border-t-2 border-dashed mt-4">
        <p>¡Gracias por su visita!</p>
        <p>Conserve este recibo para cualquier reclamo.</p>
        <p className="mt-2">{new Date().toLocaleDateString()} - {new Date().toLocaleTimeString()}</p>
      </div>
    </div>
  )
})

ReciboPrint.displayName = 'ReciboPrint'