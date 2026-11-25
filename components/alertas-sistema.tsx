'use client'
// Alertas del sistema: se calculan con las reglas que el admin define en
// Configuración → Alertas (vehículo mucho tiempo adentro, pagos atrasados, parqueadero lleno).
// No se guardan: aparecen mientras la condición se cumpla y se ven en el panel de Avisos.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useConfig } from '@/lib/config-store'
import { usePrefs } from '@/lib/prefs'
import { reproducir } from '@/lib/sonidos'

export type AlertaSistema = {
  id: string
  tipo: 'tiempo_prolongado' | 'pago_atrasado' | 'capacidad'
  titulo: string
  detalle: string
  alta: boolean
  href: string
}

const VISTAS_KEY = 'alertas-vistas'
const leerVistas = (): Set<string> => {
  try { return new Set(JSON.parse(sessionStorage.getItem(VISTAS_KEY) || '[]')) } catch { return new Set() }
}

function duracion(horas: number) {
  if (horas < 24) return `${Math.floor(horas)} h`
  const d = Math.floor(horas / 24)
  return `${d} día${d === 1 ? '' : 's'}`
}

export function useAlertasSistema(activo: boolean) {
  const supabase = useMemo(() => createClient(), [])
  const cfg = useConfig()
  const prefs = usePrefs()
  const [todas, setTodas] = useState<AlertaSistema[]>([])
  const [vistas, setVistas] = useState<Set<string>>(new Set())
  const [cargado, setCargado] = useState(false)
  const previos = useRef<Map<string, number>>(new Map())
  const primera = useRef(true)

  const r = cfg.alertas
  const reglasKey = JSON.stringify([r, cfg.capacidad.cupos_carros, cfg.capacidad.cupos_motos])

  const cargar = useCallback(async () => {
    if (!activo) return
    const nuevas: AlertaSistema[] = []
    const ahora = Date.now()

    if (r.tiempo_prolongado.activa || r.capacidad.activa) {
      const { data: act } = await supabase
        .from('registros').select('id, placa, tipo_vehiculo, fecha_entrada').eq('estado_registro', 'activo')
      const activos = act ?? []

      if (r.tiempo_prolongado.activa) {
        for (const v of activos) {
          const horas = (ahora - new Date(v.fecha_entrada).getTime()) / 3600000
          if (horas >= r.tiempo_prolongado.horas) {
            nuevas.push({
              id: `tp-${v.id}`, tipo: 'tiempo_prolongado', alta: horas >= r.tiempo_prolongado.horas * 2,
              titulo: `${(v.placa || 'Sin placa').toUpperCase()} lleva ${duracion(horas)} adentro`,
              detalle: `Supera las ${r.tiempo_prolongado.horas} h configuradas.`, href: '/visitantes',
            })
          }
        }
      }

      if (r.capacidad.activa) {
        for (const [tipo, cupo, nombre] of [['carro', cfg.capacidad.cupos_carros, 'carros'], ['moto', cfg.capacidad.cupos_motos, 'motos']] as const) {
          if (!cupo) continue
          const n = activos.filter(v => v.tipo_vehiculo?.toLowerCase() === tipo).length
          const pct = Math.round((n / cupo) * 100)
          if (pct >= r.capacidad.porcentaje) {
            nuevas.push({
              id: `cap-${tipo}`, tipo: 'capacidad', alta: n >= cupo,
              titulo: n >= cupo ? `Cupos de ${nombre} agotados` : `Cupos de ${nombre} al ${pct}%`,
              detalle: `${n} de ${cupo} ocupados.`, href: '/visitantes',
            })
          }
        }
      }
    }

    if (r.pago_atrasado.activa) {
      const { data: pen } = await supabase
        .from('registros').select('id, fecha_salida, valor_cobrado')
        .eq('estado_registro', 'finalizado').eq('estado_pago', 'pendiente')
      const atrasados = (pen ?? []).filter(p => p.fecha_salida && (ahora - new Date(p.fecha_salida).getTime()) / 86400000 >= r.pago_atrasado.dias)
      if (atrasados.length > 0) {
        const total = atrasados.reduce((s, p) => s + (p.valor_cobrado || 0), 0)
        nuevas.push({
          id: 'pa', tipo: 'pago_atrasado', alta: atrasados.length >= 5,
          titulo: `${atrasados.length} pago${atrasados.length === 1 ? '' : 's'} pendiente${atrasados.length === 1 ? '' : 's'} con más de ${r.pago_atrasado.dias} días`,
          detalle: `Por cobrar: ${new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(total)}`,
          href: '/pagos-pendientes',
        })
      }
    }
    setTodas(nuevas)
    setCargado(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, supabase, reglasKey])

  useEffect(() => {
    if (!activo) return
    setVistas(leerVistas())
    cargar()
    const t = setInterval(cargar, 60_000)
    let debounce: ReturnType<typeof setTimeout> | undefined
    const canal = supabase.channel('alertas_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => {
        clearTimeout(debounce); debounce = setTimeout(cargar, 1500)
      }).subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); clearTimeout(debounce); document.removeEventListener('visibilitychange', alVolver); supabase.removeChannel(canal) }
  }, [activo, supabase, cargar])

  // Lo que ve esta persona: según los tipos de alerta que dejó activos en este dispositivo
  const visibles = useMemo(() => todas.filter(a => prefs.alertasVer[a.tipo]), [todas, prefs.alertasVer])

  // Sonido cuando aparece una alerta que antes no estaba (o crecen los pagos atrasados)
  useEffect(() => {
    if (!cargado) return
    const ahoraMapa = new Map<string, number>()
    let suena = false
    for (const a of visibles) {
      const valor = a.tipo === 'pago_atrasado' ? Number(a.titulo.split(' ')[0]) : 1
      ahoraMapa.set(a.id, valor)
      const antes = previos.current.get(a.id)
      if (antes === undefined || valor > antes) suena = true
    }
    // La primera carga solo "memoriza" lo que ya había: no debe sonar al abrir la aplicación
    if (primera.current) primera.current = false
    else if (suena) reproducir('alerta')
    previos.current = ahoraMapa
  }, [visibles, cargado])

  const nuevas = useMemo(() => visibles.filter(a => !vistas.has(a.id)), [visibles, vistas])
  const marcarVistas = useCallback(() => {
    const ids = new Set([...vistas, ...visibles.map(a => a.id)])
    setVistas(ids)
    try { sessionStorage.setItem(VISTAS_KEY, JSON.stringify([...ids])) } catch { /* noop */ }
  }, [vistas, visibles])

  return { alertas: visibles, nuevas, hayAlta: nuevas.some(a => a.alta), marcarVistas }
}
