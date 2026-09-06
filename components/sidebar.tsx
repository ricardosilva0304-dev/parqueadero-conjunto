'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  LayoutDashboard, Car, Users, BarChart3, Settings,
  LogOut, X, ChevronRight, ParkingSquare, AlertCircle, History, ShieldCheck, Menu
} from 'lucide-react'

const NAV = [
  { href: '/', label: 'Resumen', icon: LayoutDashboard },
  { href: '/visitantes', label: 'Visitantes', icon: Car },
  { href: '/residentes', label: 'Propietarios', icon: Users },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare },
  { href: '/historial-qr', label: 'Control Propietarios', icon: ShieldCheck },
  { href: '/historial', label: 'Historial', icon: History },
  { href: '/reportes', label: 'Reportes', icon: BarChart3 },
]
const NAV_ADMIN = [
  { href: '/pagos-pendientes', label: 'Pagos pendientes', icon: AlertCircle },
  { href: '/configuracion', label: 'Configuración', icon: Settings },
]

// Ítems que viven siempre visibles en la barra inferior móvil.
// El resto (incluido lo de admin) queda detrás del botón "Más".
const NAV_MOVIL_PRINCIPAL = [
  { href: '/', label: 'Resumen', icon: LayoutDashboard },
  { href: '/visitantes', label: 'Visitantes', icon: Car },
  { href: '/residentes', label: 'Propietarios', icon: Users },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare },
]

export function Sidebar() {
  const pathname = usePathname()
  const [masAbierto, setMasAbierto] = useState(false)
  const [perfil, setPerfil] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const cargado = useRef(false)

  useEffect(() => {
    if (cargado.current) return
    cargado.current = true
    const supabase = createClient()
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session?.user) { setCargando(false); return }
      const { data } = await supabase
        .from('perfiles').select('id, nombre, rol').eq('id', session.user.id).single()
      if (data) setPerfil(data)
      setCargando(false)
    })
  }, [])

  useEffect(() => { setMasAbierto(false) }, [pathname])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setMasAbierto(false) }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  const isAdmin = perfil?.rol === 'admin'
  const allNav = isAdmin ? [...NAV, ...NAV_ADMIN] : NAV
  const navMas = allNav.filter(item => !NAV_MOVIL_PRINCIPAL.some(p => p.href === item.href))
  const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'
  const hayActivoEnMas = navMas.some(item => item.href === pathname)

  return (
    <>
      {/* ═══════════════ DESKTOP: aside fijo ═══════════════ */}
      <aside className="hidden lg:flex fixed top-0 left-0 h-dvh w-60 bg-[#0a0a0a] flex-col z-50">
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
            return (
              <Link key={href} href={href}
                className={[
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                  active
                    ? 'bg-white text-black'
                    : 'text-white/60 hover:text-white hover:bg-white/10',
                ].join(' ')}
              >
                <Icon size={17} className="shrink-0" />
                <span>{label}</span>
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

      {/* ═══════════════ MÓVIL: barra de botones inferior ═══════════════ */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0a0a0a] border-t border-white/10
                       pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.25)]">
        <div className="grid grid-cols-5 h-[64px]">
          {NAV_MOVIL_PRINCIPAL.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href}
                className="flex flex-col items-center justify-center gap-1 active:bg-white/5 transition-colors">
                <Icon size={22} className={active ? 'text-white' : 'text-white/45'} strokeWidth={active ? 2.4 : 2} />
                <span className={`text-[10px] font-semibold leading-none ${active ? 'text-white' : 'text-white/45'}`}>
                  {label}
                </span>
              </Link>
            )
          })}
          <button onClick={() => setMasAbierto(true)}
            className="flex flex-col items-center justify-center gap-1 active:bg-white/5 transition-colors">
            <Menu size={22} className={hayActivoEnMas ? 'text-white' : 'text-white/45'} strokeWidth={hayActivoEnMas ? 2.4 : 2} />
            <span className={`text-[10px] font-semibold leading-none ${hayActivoEnMas ? 'text-white' : 'text-white/45'}`}>
              Más
            </span>
          </button>
        </div>
      </nav>

      {/* Hoja "Más" — resto de secciones + usuario + salir */}
      {masAbierto && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setMasAbierto(false)} />
          <div className="absolute bottom-0 inset-x-0 bg-[#0a0a0a] rounded-t-3xl pb-[env(safe-area-inset-bottom)]
                          max-h-[80dvh] overflow-y-auto shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <div className="flex items-center justify-between px-5 pt-2 pb-4">
              <p className="font-bold text-white text-sm">Más opciones</p>
              <button onClick={() => setMasAbierto(false)} className="p-1.5 text-white/50 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="px-3 pb-3 space-y-0.5">
              {navMas.map(({ href, label, icon: Icon }) => {
                const active = pathname === href
                return (
                  <Link key={href} href={href}
                    className={[
                      'flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all',
                      active ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10',
                    ].join(' ')}>
                    <Icon size={19} className="shrink-0" />
                    <span>{label}</span>
                    {active && <ChevronRight size={14} className="ml-auto opacity-40" />}
                  </Link>
                )
              })}
            </div>

            <div className="px-3 pt-2 pb-4 border-t border-white/10 mt-2">
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 mb-2 mt-3">
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-white">{cargando ? '·' : inicial}</span>
                </div>
                <div className="flex-1 min-w-0">
                  {cargando
                    ? <div className="h-2.5 w-20 bg-white/10 rounded animate-pulse" />
                    : <p className="text-sm font-semibold text-white truncate">{perfil?.nombre || '—'}</p>}
                  <p className="text-xs text-white/40 capitalize mt-0.5">{perfil?.rol || ''}</p>
                </div>
              </div>
              <button onClick={async () => { await logout() }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium
                           text-white/60 hover:text-white hover:bg-white/10 transition-all">
                <LogOut size={18} />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
