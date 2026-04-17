'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'

// Rate limiting en memoria (por IP). En producción usar Redis o tabla en BD.
const intentosFallidos = new Map<string, { count: number; lastAttempt: number }>()
const MAX_INTENTOS = 5
const VENTANA_MS = 15 * 60 * 1000 // 15 minutos

async function obtenerIP(): Promise<string> {
  const headersList = await headers()
  return (
    headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headersList.get('x-real-ip') ||
    'desconocida'
  )
}

function verificarRateLimit(ip: string): boolean {
  const ahora = Date.now()
  const registro = intentosFallidos.get(ip)
  if (!registro) return true
  if (ahora - registro.lastAttempt > VENTANA_MS) { intentosFallidos.delete(ip); return true }
  return registro.count < MAX_INTENTOS
}

function registrarFallido(ip: string) {
  const ahora = Date.now()
  const r = intentosFallidos.get(ip)
  if (!r || ahora - r.lastAttempt > VENTANA_MS) intentosFallidos.set(ip, { count: 1, lastAttempt: ahora })
  else intentosFallidos.set(ip, { count: r.count + 1, lastAttempt: ahora })
}

export async function login(formData: FormData) {
  const ip = await obtenerIP()

  if (!verificarRateLimit(ip)) {
    return { error: 'Demasiados intentos. Espera 15 minutos antes de intentar de nuevo.' }
  }

  const supabase = await createClient()
  const cedula = (formData.get('cedula') as string)?.trim()
  const password = formData.get('password') as string

  if (!cedula || !password) return { error: 'Ingresa tu cédula y contraseña.' }
  if (!/^\d{5,12}$/.test(cedula)) return { error: 'Formato de cédula inválido.' }

  // NOTA: Si migras a producción con usuarios nuevos, cambia este dominio
  // por algo menos obvio como @parqueaderointerno.local
  const email = `${cedula}@sistema.com`

  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    registrarFallido(ip)
    return { error: 'Cédula o contraseña incorrecta.' } // Mensaje genérico siempre
  }

  intentosFallidos.delete(ip)
  redirect('/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}