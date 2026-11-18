'use client'
import { CarFront, Bike } from 'lucide-react'

type Tipo = 'carro' | 'moto' | string | null | undefined
type Tamano = 'xs' | 'sm' | 'md' | 'lg'

const TAMANOS: Record<Tamano, { caja: string; icono: number }> = {
  xs: { caja: 'w-5 h-5 rounded-md', icono: 10 },
  sm: { caja: 'w-7 h-7 rounded-lg', icono: 14 },
  md: { caja: 'w-9 h-9 rounded-xl', icono: 17 },
  lg: { caja: 'w-14 h-14 rounded-2xl', icono: 26 },
}

function esCarro(tipo: Tipo) {
  return (tipo || '').toLowerCase() === 'carro'
}

/** Ícono de vehículo con fondo de color a modo de "badge" — reemplaza los
 *  Car/Bike sueltos que se veían muy planos. Carro = azul, moto = violeta.
 *  Con mono=true se usa una versión sin color, solo el trazo en gris
 *  (para contextos donde no se quiere tanto color, como el ticket). */
export function VehiculoIcon({ tipo, size = 'md', className = '', mono = false }: { tipo: Tipo; size?: Tamano; className?: string; mono?: boolean }) {
  const carro = esCarro(tipo)
  const { caja, icono } = TAMANOS[size]

  if (mono) {
    return carro
      ? <CarFront size={icono} className={`text-gray-500 shrink-0 ${className}`} strokeWidth={2.2} />
      : <Bike size={icono} className={`text-gray-500 shrink-0 ${className}`} strokeWidth={2.2} />
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${caja}
        ${carro ? 'bg-blue-500' : 'bg-violet-500'} ${className}`}
    >
      {carro
        ? <CarFront size={icono} className="text-white" strokeWidth={2.2} />
        : <Bike size={icono} className="text-white" strokeWidth={2.2} />}
    </span>
  )
}

/** Chip pequeño con ícono + conteo, para cabeceras (ej. "3 carros"). */
export function VehiculoContador({ tipo, count }: { tipo: Tipo; count: number }) {
  const carro = esCarro(tipo)
  return (
    <span className={`inline-flex items-center gap-1 pl-0.5 pr-2 py-0.5 rounded-md text-[11px] font-bold
      ${carro ? 'bg-blue-50 text-blue-600 dark:text-blue-300' : 'bg-violet-50 text-violet-600 dark:text-violet-300'}`}>
      <VehiculoIcon tipo={tipo} size="xs" />
      {count}
    </span>
  )
}