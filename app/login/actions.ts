'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { normalizarSeguridad, type ConfigSeguridad } from '@/lib/config'

// Intentos máximos y minutos de bloqueo: los define el admin en Configuración → Seguridad
// (la tabla configuracion se puede leer sin sesión, así que sirve también antes de entrar).
async function leerSeguridad(): Promise<ConfigSeguridad> {
  const supabase = await createClient()
  const { data } = await supabase.from('configuracion').select('seguridad').eq('id', 1).maybeSingle()
  return normalizarSeguridad(data?.seguridad)
}

// Rate limiting persistente en Supabase.
// La tabla login_intentos NO es accesible directamente con la clave pública
// (RLS sin políticas). Todo pasa por funciones de la base de datos:
//   · get_login_intento(ip)          → lee el contador de esa IP
//   · upsert_login_intento(...)      → suma un intento fallido
//   · limpiar_login_intentos(ip)     → solo usuarios autenticados (tras un login correcto)

async function obtenerIP(): Promise<string> {
  const headersList = await headers()
  return (
    headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headersList.get('x-real-ip') ||
    'desconocida'
  )
}

async function verificarRateLimit(ip: string, seg: ConfigSeguridad): Promise<boolean> {
  const supabase = await createClient()
  const { data: filas } = await supabase.rpc('get_login_intento', { p_ip: ip })
  const data = Array.isArray(filas) ? filas[0] : filas

  if (!data) return true

  const ahora = Date.now()
  const ultimoIntento = new Date(data.updated_at).getTime()

  if (ahora - ultimoIntento > seg.bloqueo_minutos * 60_000) return true

  return data.count < seg.max_intentos
}

// FIX: upsert atómico usando SQL nativo para evitar race condition.
// Antes: SELECT luego upsert → dos peticiones simultáneas podían leer
// el mismo count y ambas escribir el mismo valor incrementado.
// Ahora: un solo upsert con lógica condicional en la BD.
async function registrarFallido(ip: string, seg: ConfigSeguridad) {
  const supabase = await createClient()
  const ahora = new Date().toISOString()
  const ventanaInicio = new Date(Date.now() - seg.bloqueo_minutos * 60_000).toISOString()

  // Upsert atómico: si el registro existe y está dentro de la ventana,
  // incrementa count; si está vencido o no existe, reinicia a 1.
  await supabase.rpc('upsert_login_intento', {
    p_ip: ip,
    p_ahora: ahora,
    p_ventana_inicio: ventanaInicio,
  })
}

async function limpiarIntentos(ip: string) {
  const supabase = await createClient()
  // Se ejecuta con la sesión recién iniciada (rol authenticated). Un visitante
  // sin sesión no puede reiniciar su propio contador.
  await supabase.rpc('limpiar_login_intentos', { p_ip: ip })
}

export async function login(formData: FormData) {
  const ip = await obtenerIP()
  const seg = await leerSeguridad()

  if (!(await verificarRateLimit(ip, seg))) {
    return { error: `Demasiados intentos. Espera ${seg.bloqueo_minutos} minuto${seg.bloqueo_minutos === 1 ? '' : 's'} antes de intentar de nuevo.` }
  }

  const supabase = await createClient()
  const cedula = (formData.get('cedula') as string)?.trim()
  const password = formData.get('password') as string

  if (!cedula || !password) return { error: 'Ingresa tu cédula y contraseña.' }
  if (!/^\d{5,12}$/.test(cedula)) return { error: 'Formato de cédula inválido.' }

  const email = `${cedula}@sistema.com`

  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    await registrarFallido(ip, seg)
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