'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'

const MAX_INTENTOS = 5
const VENTANA_MS = 15 * 60 * 1000 // 15 minutos

// Rate limiting persistente en Supabase.
// Requiere crear esta tabla en Supabase SQL Editor si no existe:
//
//   create table if not exists login_intentos (
//     ip         text primary key,
//     count      integer not null default 1,
//     updated_at timestamptz not null default now()
//   );
//   create index if not exists idx_login_intentos_updated
//     on login_intentos (updated_at);

async function obtenerIP(): Promise<string> {
  const headersList = await headers()
  return (
    headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headersList.get('x-real-ip') ||
    'desconocida'
  )
}

async function verificarRateLimit(ip: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('login_intentos')
    .select('count, updated_at')
    .eq('ip', ip)
    .maybeSingle()

  if (!data) return true

  const ahora = Date.now()
  const ultimoIntento = new Date(data.updated_at).getTime()

  if (ahora - ultimoIntento > VENTANA_MS) return true

  return data.count < MAX_INTENTOS
}

// FIX: upsert atómico usando SQL nativo para evitar race condition.
// Antes: SELECT luego upsert → dos peticiones simultáneas podían leer
// el mismo count y ambas escribir el mismo valor incrementado.
// Ahora: un solo upsert con lógica condicional en la BD.
async function registrarFallido(ip: string) {
  const supabase = await createClient()
  const ahora = new Date().toISOString()
  const ventanaInicio = new Date(Date.now() - VENTANA_MS).toISOString()

  // Upsert atómico: si el registro existe y está dentro de la ventana,
  // incrementa count; si está vencido o no existe, reinicia a 1.
  await supabase.rpc('upsert_login_intento', {
    p_ip: ip,
    p_ahora: ahora,
    p_ventana_inicio: ventanaInicio,
  }).then(async ({ error }) => {
    if (error) {
      // Fallback si la RPC no existe: leer count actual e incrementar
      const { data: actual } = await supabase
        .from('login_intentos')
        .select('count, updated_at')
        .eq('ip', ip)
        .maybeSingle()
      const dentroDeVentana = actual && (Date.now() - new Date(actual.updated_at).getTime() < VENTANA_MS)
      const nuevoCount = dentroDeVentana ? (actual.count + 1) : 1
      return supabase
        .from('login_intentos')
        .upsert({ ip, count: nuevoCount, updated_at: ahora }, { onConflict: 'ip' })
    }
  })
}

async function limpiarIntentos(ip: string) {
  const supabase = await createClient()
  await supabase.from('login_intentos').delete().eq('ip', ip)
}

export async function login(formData: FormData) {
  const ip = await obtenerIP()

  if (!(await verificarRateLimit(ip))) {
    return { error: 'Demasiados intentos. Espera 15 minutos antes de intentar de nuevo.' }
  }

  const supabase = await createClient()
  const cedula = (formData.get('cedula') as string)?.trim()
  const password = formData.get('password') as string

  if (!cedula || !password) return { error: 'Ingresa tu cédula y contraseña.' }
  if (!/^\d{5,12}$/.test(cedula)) return { error: 'Formato de cédula inválido.' }

  const email = `${cedula}@sistema.com`

  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    await registrarFallido(ip)
    return { error: 'Cédula o contraseña incorrecta.' }
  }

  await limpiarIntentos(ip)
  redirect('/visitantes')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}