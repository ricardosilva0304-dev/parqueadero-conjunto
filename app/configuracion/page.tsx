'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Sidebar } from '@/components/sidebar'
import ConfiguracionAdmin from './admin'
import ConfiguracionVigilante from './vigilante'

// Punto de entrada: el administrador ve la configuración completa; el vigilante,
// solo sus preferencias del equipo (apariencia, atajos, sonidos y ayuda).
export default function ConfiguracionPage() {
  // undefined = cargando · null = sin sesión
  const [sesion, setSesion] = useState<{ id: string; rol: string } | null | undefined>(undefined)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session?.user) { setSesion(null); return }
      const { data } = await supabase.from('perfiles').select('rol').eq('id', session.user.id).single()
      setSesion({ id: session.user.id, rol: data?.rol ?? '' })
    })
  }, [])

  if (!sesion) {
    return (
      <div className="min-h-dvh bg-app">
        <Sidebar />
      </div>
    )
  }
  return sesion.rol === 'admin' ? <ConfiguracionAdmin /> : <ConfiguracionVigilante userId={sesion.id} />
}
