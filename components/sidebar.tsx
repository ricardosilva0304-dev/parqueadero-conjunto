'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Car, Users, BarChart3, Settings, LogOut, X,
  ParkingSquare, AlertCircle, History, QrCode,
} from 'lucide-react'

/** Evento que dispara el botón de hamburguesa del TopBar para abrir/cerrar el menú móvil. */
export const EVENTO_MENU = 'sidebar:toggle'

// `corto` es el texto que cabe bajo el ícono en el riel angosto; `label` se usa
// como nombre completo (tooltip y lectores de pantalla).
type NavItem = { href: string; label: string; corto?: string; icon: any; group: string }

const NAV: NavItem[] = [
  { href: '/visitantes', label: 'Accesos', icon: Car, group: 'Operación' },
  { href: '/residentes', label: 'Propietarios', icon: Users, group: 'Operación' },
  { href: '/vehiculos', label: 'Vehículos', icon: ParkingSquare, group: 'Operación' },
  { href: '/historial', label: 'Historial', icon: History, group: 'Operación' },
  { href: '/reportes', label: 'Reportes', icon: BarChart3, group: 'Gestión' },
  { href: '/pagos-pendientes', label: 'Pagos pendientes', corto: 'Pagos', icon: AlertCircle, group: 'Gestión' },
  { href: '/accesos-qr', label: 'Accesos QR', icon: QrCode, group: 'Gestión' },
]
const NAV_ADMIN: NavItem[] = [
  { href: '/configuracion', label: 'Configuración', corto: 'Ajustes', icon: Settings, group: 'Administración' },
]

// Ícono de cada sección — se reutiliza en el TopBar de escritorio para mostrar
// siempre el mismo ícono que tiene la sección activa en el Sidebar.
export const NAV_ICONOS: Record<string, any> = Object.fromEntries(
  [...NAV, ...NAV_ADMIN].map(({ href, icon }) => [href, icon])
)

// Agrupa una lista de ítems por su campo `group`, preservando el orden de aparición.
function agrupar(items: NavItem[]): [string, NavItem[]][] {
  const mapa = new Map<string, NavItem[]>()
  items.forEach(item => {
    if (!mapa.has(item.group)) mapa.set(item.group, [])
    mapa.get(item.group)!.push(item)
  })
  return Array.from(mapa.entries())
}

// ── Paleta del riel (tomada de la referencia) ──
// fondo #131320 · ítem activo #2a1e62 · texto suave #a39dbf · acento caléndula #ffb020

/** Ancho del riel. Las páginas reservan este espacio con `lg:ml-64`; ver <AjusteMargen />. */
const ANCHO_RIEL = '6rem' // 96px — equivale a w-24

/**
 * Las páginas actuales reservan el espacio del sidebar con `lg:ml-64` (256px).
 * Como ahora el riel mide solo 96px, esta regla ajusta ese margen sin tener que
 * editar cada página. Si prefieres, cambia `lg:ml-64` por `lg:ml-24` en las páginas
 * y elimina este componente.
 */
function AjusteMargen() {
  return (
    <style>{`@media (min-width: 1024px) { .lg\\:ml-64 { margin-left: ${ANCHO_RIEL} !important; } }`}</style>
  )
}

function Avatar({ inicial, cargando }: { inicial: string; cargando: boolean }) {
  return (
    <div className="relative shrink-0">
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3a2d5c] to-[#241b3d] ring-1 ring-white/15 flex items-center justify-center">
        <span className="text-[13px] font-bold text-white">{cargando ? '·' : inicial}</span>
      </div>
      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#131320]" />
    </div>
  )
}

type PanelProps = { pathname: string; nav: NavItem[]; perfil: any; cargando: boolean; onCerrar?: () => void }

/** Contenido del riel — se reutiliza en el aside de escritorio y en el cajón móvil. */
function PanelMenu({ pathname, nav, perfil, cargando, onCerrar }: PanelProps) {
  const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'
  const primerNombre = perfil?.nombre?.split(' ')[0] || ''

  return (
    <div className="flex flex-col h-full">
      {/* Marca (y cerrar en móvil) */}
      <div className="flex flex-col items-center gap-2 px-2 pt-3 pb-2">
        {onCerrar && (
          <button
            onClick={onCerrar}
            aria-label="Cerrar menú"
            className="w-8 h-8 rounded-lg text-[#a39dbf] hover:text-white hover:bg-white/[0.06]
              flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#ffb020]"
          >
            <X size={18} />
          </button>
        )}
        <div
          title="El Parque de las Flores"
          className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center
            shadow-[0_8px_20px_-8px_rgba(255,140,40,0.8)]"
        >
          <span className="text-[13px] font-black text-[#2a1600] tracking-tight">PF</span>
        </div>
      </div>

      {/* Navegación */}
      <nav
        aria-label="Navegación principal"
        className="flex-1 min-h-0 overflow-y-auto px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {agrupar(nav).map(([grupo, items], i) => (
          <div key={grupo} className={i > 0 ? 'mt-2 pt-2 border-t border-white/[0.07]' : ''}>
            <div className="space-y-1">
              {items.map(({ href, label, corto, icon: Icon }) => {
                const activo = pathname === href
                return (
                  <Link
                    key={href}
                    href={href}
                    title={label}
                    aria-label={label}
                    aria-current={activo ? 'page' : undefined}
                    className={[
                      'flex flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-2.5',
                      'text-[10.5px] leading-tight text-center font-medium break-words',
                      'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#ffb020]',
                      activo
                        ? 'bg-[#2a1e62] text-white'
                        : 'text-[#a39dbf] hover:text-white hover:bg-white/[0.05]',
                    ].join(' ')}
                  >
                    <Icon size={20} strokeWidth={activo ? 2.3 : 1.9} aria-hidden />
                    <span className="max-w-full">{corto ?? label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Usuario + salir */}
      <div className="px-2 pt-2 pb-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.07]">
        <div className="flex flex-col items-center gap-1 py-1" title={perfil?.nombre || ''}>
          <Avatar inicial={inicial} cargando={cargando} />
          {cargando
            ? <div className="h-2 w-10 bg-white/10 rounded animate-pulse" />
            : <p className="max-w-full truncate text-[10px] font-medium text-[#a39dbf]">{primerNombre || '—'}</p>}
        </div>

        <button
          onClick={async () => { await logout() }}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className="mt-1 w-full flex flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-2
            text-[10.5px] leading-tight font-medium text-[#a39dbf] hover:text-white hover:bg-rose-500/10
            transition-colors focus-visible:outline-2 focus-visible:outline-[#ffb020]"
        >
          <LogOut size={20} strokeWidth={1.9} className="text-[#ff8f6b]" aria-hidden />
          Salir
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
      <AjusteMargen />

      {/* ═══════════════ ESCRITORIO: riel fijo ═══════════════ */}
      <aside
        className="hidden lg:block fixed top-0 left-0 h-dvh w-24 z-50 overflow-hidden
          bg-[#131320] border-r border-white/[0.06]"
      >
        <PanelMenu pathname={pathname} nav={nav} perfil={perfil} cargando={cargando} />
      </aside>

      {/* ═══════════════ MÓVIL: mismo riel, como cajón con hamburguesa ═══════════════ */}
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
          className={`absolute inset-y-0 left-0 w-24 overflow-hidden
            bg-[#131320] border-r border-white/10 shadow-2xl
            pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-out
            ${abierto ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <PanelMenu pathname={pathname} nav={nav} perfil={perfil} cargando={cargando} onCerrar={() => setAbierto(false)} />
        </aside>
      </div>
    </>
  )
}