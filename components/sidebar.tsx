'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  LayoutDashboard, Car, Users, BarChart3, Settings,
  LogOut, X, ChevronRight, ParkingSquare, AlertCircle, History, QrCode
} from 'lucide-react'

const NAV = [
  { href: '/', label: 'Resumen', icon: LayoutDashboard },
  { href: '/visitantes', label: 'Visitantes', icon: Car },
  { href: '/residentes', label: 'Propietarios', icon: Users },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare },
  { href: '/acceso-qr', label: 'Acceso QR', icon: QrCode },
  { href: '/historial', label: 'Historial', icon: History },
  { href: '/reportes', label: 'Reportes', icon: BarChart3 },
]
const NAV_ADMIN = [
  { href: '/pagos-pendientes', label: 'Pagos pendientes', icon: AlertCircle },
  { href: '/configuracion', label: 'Configuración', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [perfil, setPerfil] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const cargado = useRef(false)

  useEffect(() => {
    if (cargado.current) return
    cargado.current = true
    const supabase = createClient()
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session?.user) { setCargando(false); return }
      const { data, error } = await supabase
        .from('perfiles').select('id, nombre, rol').eq('id', session.user.id).single()
      if (data) {
        setPerfil(data)
      } else {
        // Fallback: si la tabla perfiles no tiene RLS policy o la fila no existe,
        // mostramos el email del usuario para que el sidebar no quede vacío.
        // Solución permanente: agregar policy SELECT en Supabase → tabla perfiles.
        if (error) console.warn('[Sidebar] No se pudo cargar perfil:', error.message)
        const email = session.user.email ?? ''
        setPerfil({ id: session.user.id, nombre: email.split('@')[0], rol: '' })
      }
      setCargando(false)
    })
  }, [])

  // Escuchar evento global disparado por TopBar
  useEffect(() => {
    const handler = () => setOpen(true)
    window.addEventListener('sidebar:open', handler)
    return () => window.removeEventListener('sidebar:open', handler)
  }, [])

  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  const isAdmin = perfil?.rol === 'admin'
  const allNav = isAdmin ? [...NAV, ...NAV_ADMIN] : NAV
  const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'

  return (
    <>
      {/* Overlay — fixed, no afecta el flow del layout */}
      {open && (
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-sm z-40"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Aside — siempre fixed, nunca ocupa espacio en el flex raiz */}
      <aside className={[
        'fixed top-0 left-0 h-dvh w-60 bg-[#0a0a0a] flex flex-col z-50',
        'transition-transform duration-[250ms] ease-in-out will-change-transform',
        open ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
        'lg:translate-x-0 lg:shadow-none',
      ].join(' ')}>

        <button onClick={() => setOpen(false)}
          className="absolute top-4 right-4 p-1.5 text-white/40 hover:text-white lg:hidden"
          aria-label="Cerrar menú">
          <X size={18} />
        </button>

        {/* Logo */}
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shrink-0">
              <Car size={16} className="text-black" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white text-xs leading-tight">Agrupación Residencial</p>
              <p className="font-bold text-white/70 text-xs leading-tight truncate">El Parque de las Flores</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
          {allNav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            const esQR = href === '/acceso-qr'
            return (
              <Link key={href} href={href}
                className={[
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                  active
                    ? 'bg-white text-black'
                    : esQR
                      ? 'text-white/80 hover:text-white hover:bg-white/10 border border-white/10 mt-1'
                      : 'text-white/60 hover:text-white hover:bg-white/10',
                ].join(' ')}
              >
                <Icon size={17} className="shrink-0" />
                <span>{label}</span>
                {esQR && !active && (
                  <span className="ml-auto text-[9px] font-bold bg-white/15 text-white/70 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    QR
                  </span>
                )}
                {active && <ChevronRight size={14} className="ml-auto opacity-40" />}
              </Link>
            )
          })}
        </nav>

        {/* Usuario */}
        <div className="px-3 py-4 border-t border-white/10">
          <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/5 mb-2">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-white">{cargando ? '·' : inicial}</span>
            </div>
            <div className="flex-1 min-w-0">
              {cargando
                ? <div className="h-2.5 w-20 bg-white/10 rounded animate-pulse" />
                : <p className="text-sm font-semibold text-white truncate">{perfil?.nombre || '—'}</p>
              }
              <p className="text-xs text-white/40 capitalize mt-0.5">{perfil?.rol || ''}</p>
            </div>
          </div>
          <button onClick={async () => { await logout() }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                       text-white/50 hover:text-white hover:bg-white/10 transition-all duration-150">
            <LogOut size={16} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  )
}