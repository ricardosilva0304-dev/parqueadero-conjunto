'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Car, Users, BarChart3, Settings, LogOut, Bell,
  ParkingSquare, AlertCircle, History, QrCode,
} from 'lucide-react'
import { useNotificaciones, PanelAvisos, AvisoEmergente } from '@/components/notificaciones'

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

// Ícono de cada sección (útil para encabezados que quieran reutilizarlo).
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

// ── Riel de navegación ──
// Siempre oscuro (en tema claro y oscuro) · fondo #131320 · ítem activo #2a1e62 · texto #a39dbf.
// El ancho lo define --rail-w (globals.css): 4.5rem en móvil, 6rem en escritorio. Las páginas
// usan ese mismo valor como margen izquierdo, así que cambiarlo ahí basta.

const ITEM_BASE =
  'relative flex flex-col items-center justify-center gap-1 rounded-2xl w-full px-0 py-2 lg:py-2.5 ' +
  'text-[9.5px] lg:text-[10.5px] leading-tight text-center font-medium break-words ' +
  'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#ffb020]'
const ITEM_INACTIVO = 'text-[#a39dbf] hover:text-white hover:bg-white/[0.05]'
const ITEM_ACTIVO = 'bg-[#2a1e62] text-white'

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

type PanelProps = {
  pathname: string
  nav: NavItem[]
  perfil: any
  cargando: boolean
  sinLeer: number
  hayUrgente: boolean
  avisosAbiertos: boolean
  onAvisos: () => void
}

function PanelMenu({ pathname, nav, perfil, cargando, sinLeer, hayUrgente, avisosAbiertos, onAvisos }: PanelProps) {
  const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'
  const primerNombre = perfil?.nombre?.split(' ')[0] || ''

  return (
    <div className="flex flex-col h-full pt-[env(safe-area-inset-top)]">
      {/* Marca */}
      <div className="flex justify-center px-1 pt-3 pb-2">
        <div
          title="El Parque de las Flores"
          className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center
            shadow-[0_8px_20px_-8px_rgba(255,140,40,0.8)]"
        >
          <span className="text-[12px] lg:text-[13px] font-black text-[#2a1600] tracking-tight">PF</span>
        </div>
      </div>

      {/* Navegación */}
      <nav
        aria-label="Navegación principal"
        className="flex-1 min-h-0 overflow-y-auto px-0.5 lg:px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Avisos (notificaciones en tiempo real) */}
        <div className="pb-2 mb-2 border-b border-white/[0.07]">
          <button
            onClick={onAvisos}
            title="Avisos"
            aria-label={sinLeer > 0 ? `Avisos, ${sinLeer} sin leer` : 'Avisos'}
            aria-expanded={avisosAbiertos}
            className={`${ITEM_BASE} ${avisosAbiertos ? ITEM_ACTIVO : ITEM_INACTIVO}`}
          >
            <span className="relative">
              <Bell size={20} strokeWidth={avisosAbiertos ? 2.3 : 1.9} aria-hidden className={hayUrgente ? 'animate-pulse' : ''} />
              {sinLeer > 0 && (
                <span
                  className={`absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold leading-4 text-center
                    ring-2 ring-[#131320] ${hayUrgente ? 'bg-red-500 text-white' : 'bg-[#ffb020] text-[#2a1600]'}`}
                >
                  {sinLeer > 9 ? '9+' : sinLeer}
                </span>
              )}
            </span>
            <span>Avisos</span>
          </button>
        </div>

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
                    className={`${ITEM_BASE} ${activo ? ITEM_ACTIVO : ITEM_INACTIVO}`}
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
      <div className="px-0.5 lg:px-2 pt-2 pb-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.07]">
        <div className="flex flex-col items-center gap-1 py-1 px-1" title={perfil?.nombre || ''}>
          <Avatar inicial={inicial} cargando={cargando} />
          {cargando
            ? <div className="h-2 w-10 bg-white/10 rounded animate-pulse" />
            : <p className="max-w-full truncate text-[9.5px] lg:text-[10px] font-medium text-[#a39dbf]">{primerNombre || '—'}</p>}
        </div>

        <button
          onClick={async () => { await logout() }}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className={`${ITEM_BASE} mt-1 hover:text-white hover:bg-rose-500/10 text-[#a39dbf]`}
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
  const [perfil, setPerfil] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const [avisosAbiertos, setAvisosAbiertos] = useState(false)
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

  const avisos = useNotificaciones(perfil?.id ?? null)

  // El panel de avisos se cierra al cambiar de página
  useEffect(() => { setAvisosAbiertos(false) }, [pathname])

  const nav = perfil?.rol === 'admin' ? [...NAV, ...NAV_ADMIN] : NAV

  return (
    <>
      <aside
        aria-label="Menú lateral"
        className="fixed top-0 left-0 h-dvh w-[var(--rail-w)] z-50 overflow-hidden
          bg-[#131320] border-r border-white/[0.06]"
      >
        <PanelMenu
          pathname={pathname}
          nav={nav}
          perfil={perfil}
          cargando={cargando}
          sinLeer={avisos.sinLeer.length}
          hayUrgente={avisos.hayUrgente}
          avisosAbiertos={avisosAbiertos}
          onAvisos={() => setAvisosAbiertos(a => !a)}
        />
      </aside>

      <PanelAvisos
        abierto={avisosAbiertos}
        onCerrar={() => setAvisosAbiertos(false)}
        esAdmin={perfil?.rol === 'admin'}
        userId={perfil?.id ?? null}
        items={avisos.items}
        leidas={avisos.leidas}
        sinLeer={avisos.sinLeer}
        onMarcarTodo={avisos.marcarTodoLeido}
      />

      <AvisoEmergente
        aviso={avisos.nueva}
        onAbrir={() => { avisos.cerrarAviso(); setAvisosAbiertos(true) }}
        onCerrar={avisos.cerrarAviso}
      />
    </>
  )
}
