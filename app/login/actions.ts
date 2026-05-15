'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'

const MAX_INTENTOS = 5
const VENTANA_MS = 15 * 60 * 1000 // 15 minutos

// ✅ FIX: Rate limiting persistente en Supabase.
// Antes: se usaba un Map en memoria del servidor → en Vercel cada
// instancia serverless tiene su propio Map y se reinicia con cada deploy,
// haciendo el rate limiting completamente inefectivo en producción.
// Ahora: los intentos se guardan en la tabla `login_intentos` de Supabase.
//
// Debes crear esta tabla en Supabase SQL Editor:
//
//   create table if not exists login_intentos (
//     ip         text primary key,
//     count      integer not null default 1,
//     updated_at timestamptz not null default now()
//   );
//   -- Borrar automáticamente registros viejos (opcional, limpieza diaria)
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
    .single()

  if (!data) return true // No hay intentos previos

  const ahora = Date.now()
  const ultimoIntento = new Date(data.updated_at).getTime()

  // Si la ventana ya pasó, el registro es inofensivo
  if (ahora - ultimoIntento > VENTANA_MS) return true

  return data.count < MAX_INTENTOS
}

async function registrarFallido(ip: string) {
  const supabase = await createClient()
  const ahora = new Date().toISOString()

  // Upsert: si existe suma 1, si no existe crea con count=1
  const { data: existing } = await supabase
    .from('login_intentos')
    .select('count, updated_at')
    .eq('ip', ip)
    .single()

  const ventanaExpirada = existing
    ? Date.now() - new Date(existing.updated_at).getTime() > VENTANA_MS
    : true

  await supabase
    .from('login_intentos')
    .upsert({
      ip,
      count: ventanaExpirada ? 1 : (existing?.count ?? 0) + 1,
      updated_at: ahora,
    }, { onConflict: 'ip' })
}

async function limpiarIntentos(ip: string) {
  const supabase = await createClient()
  await supabase.from('login_intentos').delete().eq('ip', ip)
}

export async function login(formData: FormData) {
  const ip = await obtenerIP()

  // ✅ FIX: verificarRateLimit ahora es async y consulta Supabase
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
  redirect('/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}