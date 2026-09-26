'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Car, Users, BarChart3, Settings,
  LogOut, X, ChevronRight, ParkingSquare, AlertCircle, History, Menu, QrCode
} from 'lucide-react'

type NavItem = { href: string; label: string; icon: any; group: string }

const NAV: NavItem[] = [
  { href: '/visitantes', label: 'Accesos', icon: Car, group: 'Operación' },
  { href: '/residentes', label: 'Propietarios', icon: Users, group: 'Operación' },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare, group: 'Operación' },
  { href: '/historial', label: 'Historial', icon: History, group: 'Operación' },
  { href: '/reportes', label: 'Reportes', icon: BarChart3, group: 'Gestión' },
  { href: '/pagos-pendientes', label: 'Pagos pendientes', icon: AlertCircle, group: 'Gestión' },
  { href: '/accesos-qr', label: 'Accesos QR', icon: QrCode, group: 'Gestión' },
]
const NAV_ADMIN: NavItem[] = [
  { href: '/acceso-qr', label: 'Gestionar QR', icon: QrCode, group: 'Administración' },
  { href: '/configuracion', label: 'Configuración', icon: Settings, group: 'Administración' },
]

// Ítems que viven siempre visibles en la barra inferior móvil.
// El resto (incluido lo de admin) queda detrás del botón "Más".
// "Resumen" se fusionó con "Visitantes", ya no existe como ítem aparte.
const NAV_MOVIL_PRINCIPAL = [
  { href: '/visitantes', label: 'Accesos', icon: Car },
  { href: '/residentes', label: 'Propietarios', icon: Users },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare },
]

// Agrupa una lista de ítems de navegación por su campo `group`,
// preservando el orden de primera aparición.
function agrupar(items: NavItem[]): [string, NavItem[]][] {
  const mapa = new Map<string, NavItem[]>()
  items.forEach(item => {
    if (!mapa.has(item.group)) mapa.set(item.group, [])
    mapa.get(item.group)!.push(item)
  })
  return Array.from(mapa.entries())
}

// Pastilla de rol — mismo lenguaje de "chip" de color suave usado en el
// resto de la app (badges de estado, tipo de vehículo, etc).
function RolBadge({ rol }: { rol?: string }) {
  const estilos: Record<string, string> = {
    admin: 'bg-emerald-500/15 text-emerald-400',
    vigilante: 'bg-blue-500/15 text-blue-400',
  }
  const clase = estilos[rol || ''] || 'bg-white/10 text-white/40'
  return (
    <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide shrink-0 ${clase}`}>
      {rol || '—'}
    </span>
  )
}

// Avatar circular con iniciales + punto de "conectado" en la esquina.
function Avatar({ inicial, cargando, size = 'md' }: { inicial: string; cargando: boolean; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9'
  return (
    <div className={`relative shrink-0`}>
      <div className={`${dim} rounded-full bg-white/15 flex items-center justify-center`}>
        <span className="text-xs font-bold text-white">{cargando ? '·' : inicial}</span>
      </div>
      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0a0a0a]" />
    </div>
  )
}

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
      <aside className="hidden lg:flex fixed top-0 left-0 h-dvh w-64 bg-[#0a0a0a] flex-col z-50 overflow-hidden">
        <div className="pointer-events-none absolute -left-16 -top-16 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl" />

        {/* Logo + estado */}
        <div className="relative px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shrink-0">
              <Car size={16} className="text-black" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white text-xs leading-tight">Agrupación Residencial</p>
              <p className="font-bold text-white/70 text-xs leading-tight truncate">El Parque de las Flores</p>
            </div>
          </div>
          <span className="mt-3 inline-flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/20 text-[9px] font-bold text-emerald-400 uppercase tracking-wide">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
            </span>
            Sistema en línea
          </span>
        </div>

        {/* Nav agrupada por secciones */}
        <nav className="relative flex-1 py-3 px-3 space-y-0.5 overflow-y-auto">
          {agrupar(allNav).map(([grupo, items]) => (
            <div key={grupo}>
              <p className="px-3 pt-4 pb-1.5 text-[10px] font-bold text-white/25 uppercase tracking-widest first:pt-1">
                {grupo}
              </p>
              {items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href
                return (
                  <Link key={href} href={href}
                    className={[
                      'group flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-sm transition-all duration-150',
                      active
                        ? 'bg-white text-black font-bold shadow-sm'
                        : 'text-white/55 font-medium hover:text-white hover:bg-white/5',
                    ].join(' ')}
                  >
                    <span className={[
                      'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                      active ? 'bg-black/5' : 'bg-white/5 group-hover:bg-white/10',
                    ].join(' ')}>
                      <Icon size={15} className="shrink-0" />
                    </span>
                    <span className="truncate">{label}</span>
                    {active && <ChevronRight size={14} className="ml-auto opacity-40 shrink-0" />}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        {/* Usuario */}
        <div className="relative px-3 py-4 border-t border-white/10">
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/5 mb-2">
            <Avatar inicial={inicial} cargando={cargando} />
            <div className="flex-1 min-w-0">
              {cargando
                ? <div className="h-2.5 w-20 bg-white/10 rounded animate-pulse" />
                : <p className="text-sm font-semibold text-white truncate">{perfil?.nombre || '—'}</p>
              }
              <div className="mt-1">
                <RolBadge rol={perfil?.rol} />
              </div>
            </div>
          </div>
          <button onClick={async () => { await logout() }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium
                       text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-all duration-150">
            <LogOut size={16} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* ═══════════════ MÓVIL: barra de botones inferior ═══════════════ */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0a0a0a] border-t border-white/10
                       pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.25)]">
        <div className="grid grid-cols-4 h-[64px]">
          {NAV_MOVIL_PRINCIPAL.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href}
                className="relative flex flex-col items-center justify-center gap-1 active:bg-white/5 transition-colors">
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-400" />}
                <Icon size={22} className={active ? 'text-white' : 'text-white/45'} strokeWidth={active ? 2.4 : 2} />
                <span className={`text-[10px] font-semibold leading-none ${active ? 'text-white' : 'text-white/45'}`}>
                  {label}
                </span>
              </Link>
            )
          })}
          <button onClick={() => setMasAbierto(true)}
            className="relative flex flex-col items-center justify-center gap-1 active:bg-white/5 transition-colors">
            {hayActivoEnMas && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-400" />}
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
            <div className="relative flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <div className="relative flex items-center justify-between px-5 pt-2 pb-4">
              <div>
                <p className="font-bold text-white text-sm">Más opciones</p>
                <p className="text-[11px] text-white/40">Secciones y ajustes de tu cuenta</p>
              </div>
              <button onClick={() => setMasAbierto(false)}
                className="p-1.5 rounded-lg bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="relative px-3 pb-2">
              {agrupar(navMas).map(([grupo, items]) => (
                <div key={grupo} className="mb-1">
                  <p className="px-4 pt-3 pb-1.5 text-[10px] font-bold text-white/25 uppercase tracking-widest">
                    {grupo}
                  </p>
                  <div className="space-y-0.5">
                    {items.map(({ href, label, icon: Icon }) => {
                      const active = pathname === href
                      return (
                        <Link key={href} href={href}
                          className={[
                            'flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all',
                            active ? 'bg-white text-black font-bold' : 'text-white/70 hover:bg-white/10',
                          ].join(' ')}>
                          <span className={[
                            'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                            active ? 'bg-black/5' : 'bg-white/5',
                          ].join(' ')}>
                            <Icon size={17} className="shrink-0" />
                          </span>
                          <span>{label}</span>
                          {active && <ChevronRight size={14} className="ml-auto opacity-40" />}
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="relative px-3 pt-2 pb-4 border-t border-white/10 mt-2">
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 mb-2 mt-3">
                <Avatar inicial={inicial} cargando={cargando} size="sm" />
                <div className="flex-1 min-w-0">
                  {cargando
                    ? <div className="h-2.5 w-20 bg-white/10 rounded animate-pulse" />
                    : <p className="text-sm font-semibold text-white truncate">{perfil?.nombre || '—'}</p>}
                  <div className="mt-1">
                    <RolBadge rol={perfil?.rol} />
                  </div>
                </div>
              </div>
              <button onClick={async () => { await logout() }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium
                           text-white/60 hover:text-red-400 hover:bg-red-500/10 transition-all">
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