'use client'
// Copia en memoria de la configuración, compartida por todos los componentes.
// La llena ThemeSync (que ya consulta la tabla y escucha cambios en tiempo real).

import { useSyncExternalStore } from 'react'
import { normalizarConfig, type ConfigApp } from './config'

let actual: ConfigApp = normalizarConfig(null)
let cargada = false
const oyentes = new Set<() => void>()

export function publicarConfig(fila: any) {
  actual = normalizarConfig(fila)
  cargada = true
  oyentes.forEach(f => f())
}

const suscribir = (cb: () => void) => { oyentes.add(cb); return () => { oyentes.delete(cb) } }

/** Configuración vigente (se actualiza sola cuando el admin cambia algo) */
export function useConfig(): ConfigApp {
  return useSyncExternalStore(suscribir, () => actual, () => actual)
}
export function useConfigCargada(): boolean {
  return useSyncExternalStore(suscribir, () => cargada, () => false)
}
export function configActual(): ConfigApp { return actual }
