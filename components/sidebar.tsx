'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  LayoutDashboard, Car, Users, BarChart3, Settings,
  LogOut, Menu, X, ChevronRight
} from 'lucide-react'

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/visitantes', label: 'Visitantes', icon: Car },
  { href: '/residentes', label: 'Propietarios', icon: Users },
  { href: '/reportes', label: 'Reportes', icon: BarChart3 },
]
const NAV_ADMIN = [
  { href: '/configuracion', label: 'Configuración', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [perfil, setPerfil] = useState<any>(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    const supabase = createClient()

    async function cargarPerfil(userId: string) {
      const { data } = await supabase
        .from('perfiles')
        .select('id, nombre, rol, cedula')
        .eq('id', userId)
        .single()
      if (data) setPerfil(data)
      setCargando(false)
    }

    // 1. Intentar con la sesión actual inmediatamente
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        cargarPerfil(session.user.id)
      } else {
        setCargando(false)
      }
    })

    // 2. Escuchar cambios de sesión (login/logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          await cargarPerfil(session.user.id)
        } else {
          setPerfil(null)
          setCargando(false)
        }
      }
    )

    return () => subscription.unsubscribe()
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

  const NavContent = () => (
    <>
      {/* Logo */}
      <div className="px-6 py-6 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shrink-0">
            <Car size={16} className="text-black" />
          </div>
          <span className="font-bold text-white text-base tracking-tight">
            Parqueadero<span className="text-white/50">Pro</span>
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
        {allNav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              className={`
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                transition-all duration-150
                ${active
                  ? 'bg-white text-black'
                  : 'text-white/60 hover:text-white hover:bg-white/10'
                }
              `}
            >
              <Icon size={17} className="shrink-0" />
              <span>{label}</span>
              {active && <ChevronRight size={14} className="ml-auto opacity-40" />}
            </Link>
          )
        })}
      </nav>

      {/* Usuario + logout */}
      <div className="px-3 py-4 border-t border-white/10">
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/5 mb-2">
          <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-white">
              {cargando ? '·' : inicial}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            {cargando ? (
              <div className="h-3 w-24 bg-white/10 rounded animate-pulse" />
            ) : (
              <p className="text-sm font-semibold text-white truncate">{perfil?.nombre || '—'}</p>
            )}
            <p className="text-xs text-white/40 capitalize mt-0.5">{perfil?.rol || ''}</p>
          </div>
        </div>
        <button
          onClick={() => logout()}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                     text-white/50 hover:text-white hover:bg-white/10 transition-all duration-150"
        >
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </>
  )

  return (
    <>
      {/* Topbar móvil */}
      <header className="topbar justify-between">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-white rounded-md flex items-center justify-center">
            <Car size={14} className="text-black" />
          </div>
          <span className="font-bold text-white text-sm">ParqueaderoPro</span>
        </div>
        <button onClick={() => setOpen(true)} className="p-2 text-white/70 hover:text-white" aria-label="Abrir menú">
          <Menu size={22} />
        </button>
      </header>

      <div className={`sidebar-overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />

      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <button
          onClick={() => setOpen(false)}
          className="absolute top-4 right-4 p-1.5 text-white/40 hover:text-white md:hidden"
          aria-label="Cerrar menú"
        >
          <X size={18} />
        </button>
        <NavContent />
      </aside>
    </>
  )
}