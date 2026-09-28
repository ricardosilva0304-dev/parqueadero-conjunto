'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Car, Users, BarChart3, Settings, LogOut, X, ChevronRight,
  ParkingSquare, AlertCircle, History, QrCode, ScanLine,
} from 'lucide-react'

/** Evento que dispara el botón de hamburguesa del TopBar para abrir/cerrar el menú móvil. */
export const EVENTO_MENU = 'sidebar:toggle'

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
  { href: '/acceso-qr', label: 'Gestionar QR', icon: ScanLine, group: 'Administración' },
  { href: '/configuracion', label: 'Configuración', icon: Settings, group: 'Administración' },
]

// Agrupa una lista de ítems por su campo `group`, preservando el orden de aparición.
function agrupar(items: NavItem[]): [string, NavItem[]][] {
  const mapa = new Map<string, NavItem[]>()
  items.forEach(item => {
    if (!mapa.has(item.group)) mapa.set(item.group, [])
    mapa.get(item.group)!.push(item)
  })
  return Array.from(mapa.entries())
}

// ── Paleta: tinta violeta + caléndula (por "El Parque de las Flores") ──
// fondo   #120e1d · panel #1c1630 · acento #ffb020 → #ff7a2f · texto suave #b9b0d0

function RolBadge({ rol }: { rol?: string }) {
  const estilos: Record<string, string> = {
    admin: 'border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-300',
    vigilante: 'border-[#ffb020]/40 bg-[#ffb020]/10 text-[#ffc966]',
  }
  const clase = estilos[rol || ''] || 'border-white/15 bg-white/5 text-white/40'
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full border text-[9px] font-bold uppercase tracking-wider ${clase}`}>
      {rol || '—'}
    </span>
  )
}

function Avatar({ inicial, cargando }: { inicial: string; cargando: boolean }) {
  return (
    <div className="relative shrink-0">
      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#3a2d5c] to-[#241b3d] ring-1 ring-white/15 flex items-center justify-center">
        <span className="text-sm font-bold text-white">{cargando ? '·' : inicial}</span>
      </div>
      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#1c1630]" />
    </div>
  )
}

/** Forma diagonal decorativa del lado derecho de las tarjetas (marca y usuario). */
function Diagonal() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-y-0 right-0 w-28 bg-gradient-to-br from-[#ffb020]/20 to-[#ff7a2f]/5
        [clip-path:polygon(40%_0,100%_0,100%_100%,0_100%)]"
    />
  )
}

type PanelProps = { pathname: string; nav: NavItem[]; perfil: any; cargando: boolean; onCerrar?: () => void }

/** Contenido completo del menú — se reutiliza en el aside de escritorio y en el cajón móvil. */
function PanelMenu({ pathname, nav, perfil, cargando, onCerrar }: PanelProps) {
  const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'

  return (
    <div className="relative flex flex-col h-full">
      {/* Marca + estado */}
      <div className="px-3 pt-3">
        <div className="relative overflow-hidden rounded-2xl bg-[#1c1630] border border-white/10 p-4">
          <Diagonal />
          {onCerrar && (
            <button
              onClick={onCerrar}
              aria-label="Cerrar menú"
              className="absolute top-2 right-2 z-10 w-8 h-8 rounded-lg bg-black/25 text-white/70 hover:text-white
                flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#ffb020]"
            >
              <X size={17} />
            </button>
          )}
          <div className={`relative flex items-start gap-3 ${onCerrar ? 'pr-8' : ''}`}>
            <span className="relative shrink-0">
              <span aria-hidden className="absolute inset-0 rounded-full bg-[#ffb020]/50 blur-md" />
              <span className="relative w-12 h-12 rounded-full bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(255,140,40,0.9)]">
                <Car size={22} className="text-[#2a1600]" strokeWidth={2.4} />
              </span>
            </span>
            <div className="min-w-0">
              <p className="font-bold text-white text-[15px] leading-snug break-words">Agrupación Residencial</p>
              <p className="text-[#b9b0d0] text-[13px] leading-snug break-words mt-0.5">El Parque de las Flores</p>
            </div>
          </div>
          <span className="relative mt-3 inline-flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-[9px] font-bold text-emerald-300 uppercase tracking-wider">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
            </span>
            Sistema en línea
          </span>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 min-h-0 overflow-y-auto px-3 pt-2 pb-3">
        {agrupar(nav).map(([grupo, items], i) => (
          <div key={grupo} className={i > 0 ? 'mt-3 pt-1 border-t border-white/[0.07]' : ''}>
            <p className="px-2 pt-3 pb-2 text-[10px] font-bold text-[#8a80a6] uppercase tracking-[0.14em]">{grupo}</p>
            <div className="space-y-1">
              {items.map(({ href, label, icon: Icon }) => {
                const activo = pathname === href
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={activo ? 'page' : undefined}
                    className={[
                      'group flex items-center gap-3 pl-1.5 pr-3 py-2 rounded-2xl text-[15px] transition-all duration-150',
                      'focus-visible:outline-2 focus-visible:outline-[#ffb020]',
                      activo
                        ? 'bg-gradient-to-r from-[#ffb020] to-[#ff8a2a] text-[#2a1600] font-bold shadow-[0_0_0_1px_rgba(255,176,32,0.4),0_12px_28px_-10px_rgba(255,140,40,0.85)]'
                        : 'text-[#d6cfe8] font-medium hover:text-white hover:bg-white/[0.05]',
                    ].join(' ')}
                  >
                    <span className={[
                      'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                      activo ? 'bg-[#2a1600]/15' : 'bg-white/[0.06] text-[#b9b0d0] group-hover:bg-white/10',
                    ].join(' ')}>
                      <Icon size={18} strokeWidth={activo ? 2.4 : 2} />
                    </span>
                    <span className="truncate">{label}</span>
                    {activo && <ChevronRight size={16} className="ml-auto shrink-0 opacity-70" />}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Usuario + salir */}
      <div className="px-3 pt-1 pb-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="relative overflow-hidden rounded-2xl bg-[#1c1630] border border-white/10 p-3">
          <Diagonal />
          <div className="relative flex items-center gap-3">
            <Avatar inicial={inicial} cargando={cargando} />
            <div className="min-w-0 space-y-1">
              {cargando
                ? <div className="h-3 w-24 bg-white/10 rounded animate-pulse" />
                : <p className="text-sm font-bold text-white truncate">{perfil?.nombre || '—'}</p>}
              <RolBadge rol={perfil?.rol} />
            </div>
          </div>
        </div>

        <button
          onClick={async () => { await logout() }}
          className="mt-2 w-full flex items-center gap-3 pl-1.5 pr-3 py-1.5 rounded-2xl text-sm font-medium text-[#d6cfe8]
            hover:text-white hover:bg-rose-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-[#ffb020]"
        >
          <span className="w-9 h-9 rounded-xl flex items-center justify-center">
            <LogOut size={18} className="text-[#ff8f6b]" />
          </span>
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

export function Sidebar() {
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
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

  // Cerrar al cambiar de página
  useEffect(() => { setAbierto(false) }, [pathname])

  // Hamburguesa del TopBar + tecla Escape
  useEffect(() => {
    const alternar = () => setAbierto(a => !a)
    const alEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    window.addEventListener(EVENTO_MENU, alternar)
    document.addEventListener('keydown', alEscape)
    return () => {
      window.removeEventListener(EVENTO_MENU, alternar)
      document.removeEventListener('keydown', alEscape)
    }
  }, [])

  // Bloquear el scroll de la página mientras el cajón está abierto
  useEffect(() => {
    document.body.style.overflow = abierto ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [abierto])

  const nav = perfil?.rol === 'admin' ? [...NAV, ...NAV_ADMIN] : NAV

  return (
    <>
      {/* ═══════════════ ESCRITORIO: aside fijo ═══════════════ */}
      <aside className="hidden lg:block fixed top-0 left-0 h-dvh w-80 z-50 overflow-hidden
        bg-gradient-to-b from-[#161027] to-[#0d0a16] border-r border-white/[0.06]">
        <div className="pointer-events-none absolute -left-20 -top-20 w-64 h-64 rounded-full bg-[#ffb020]/10 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-24 w-64 h-64 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <PanelMenu pathname={pathname} nav={nav} perfil={perfil} cargando={cargando} />
      </aside>

      {/* ═══════════════ MÓVIL: cajón lateral con hamburguesa ═══════════════ */}
      <div
        className={`lg:hidden fixed inset-0 z-[60] transition-[visibility] duration-300 ${abierto ? 'visible' : 'invisible'}`}
        aria-hidden={!abierto}
      >
        <div
          onClick={() => setAbierto(false)}
          className={`absolute inset-0 bg-[#0a0712]/70 backdrop-blur-sm transition-opacity duration-300 ${abierto ? 'opacity-100' : 'opacity-0'}`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
          className={`absolute inset-y-0 left-0 w-[84vw] max-w-[320px] overflow-hidden
            bg-gradient-to-b from-[#161027] to-[#0d0a16] border-r border-white/10 shadow-2xl
            pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-out
            ${abierto ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div className="pointer-events-none absolute -left-20 -top-20 w-64 h-64 rounded-full bg-[#ffb020]/10 blur-3xl" />
          <PanelMenu pathname={pathname} nav={nav} perfil={perfil} cargando={cargando} onCerrar={() => setAbierto(false)} />
        </aside>
      </div>
    </>
  )
}