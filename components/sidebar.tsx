'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/client'
import {
  Car, Users, BarChart3, Settings, LogOut, Bell, Menu, X,
  ParkingSquare, AlertCircle, History, QrCode,
} from 'lucide-react'
import { useNotificaciones, PanelAvisos, AvisoEmergente } from '@/components/notificaciones'
import { useAlertasSistema } from '@/components/alertas-sistema'
import { useConfig, useConfigCargada } from '@/lib/config-store'
import { PERMISO_DE_RUTA } from '@/lib/config'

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
  { href: '/configuracion', label: 'Configuración', corto: 'Ajustes', icon: Settings, group: 'Ajustes' },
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
// Siempre oscuro (en tema claro y oscuro) · fondo negro #000 · ítem activo #2a1e62 · texto #a39dbf.
// El ancho lo define --rail-w (globals.css): 0 en móvil (menú con hamburguesa), 4.5rem en tablet, 6rem en escritorio. Las páginas
// usan ese mismo valor como margen izquierdo, así que cambiarlo ahí basta.

const ITEM_BASE =
  'relative flex flex-col items-center justify-center gap-1 rounded-2xl w-full px-0 py-2 lg:py-2.5 ' +
  'text-[9.5px] lg:text-[10.5px] leading-tight text-center font-medium break-words ' +
  'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand'
const ITEM_INACTIVO = 'text-[#a3a3a3] hover:text-white hover:bg-white/[0.05]'
const ITEM_ACTIVO = 'bg-brand/15 text-white'

// Reloj vertical (va encima del botón de cerrar sesión): horas arriba, minutos abajo y segundos pequeños al lado de los minutos.
// Arranca en null y se llena al montar para no desajustar la hidratación (servidor vs. navegador).
function Reloj() {
  const [ahora, setAhora] = useState<Date | null>(null)

  useEffect(() => {
    setAhora(new Date())
    const id = setInterval(() => setAhora(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const dos = (n: number) => String(n).padStart(2, '0')
  const hh = ahora ? dos(ahora.getHours()) : '--'
  const mm = ahora ? dos(ahora.getMinutes()) : '--'
  const ss = ahora ? dos(ahora.getSeconds()) : '--'

  return (
    <div
      role="timer"
      aria-label={ahora ? `Hora actual ${hh}:${mm}:${ss}` : 'Hora actual'}
      className="flex flex-col items-center leading-none tabular-nums text-white select-none"
    >
      <span className="text-[26px] lg:text-[32px] font-extrabold tracking-tight">{hh}</span>
      <div className="mt-1 flex items-start gap-0.5">
        <span className="text-[26px] lg:text-[32px] font-extrabold tracking-tight text-[#a3a3a3]">{mm}</span>
        <span className="mt-1 text-[9px] lg:text-[10px] font-bold text-brand">{ss}</span>
      </div>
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
  onCerrarMenu: () => void
}

function PanelMenu({ pathname, nav, perfil, cargando, sinLeer, hayUrgente, avisosAbiertos, onAvisos, onCerrarMenu }: PanelProps) {
  const primerNombre = perfil?.nombre?.split(' ')[0] || ''

  return (
    <div className="flex flex-col h-full pt-[env(safe-area-inset-top)]">
      {/* Cerrar menú (solo móvil) */}
      <div className="md:hidden flex justify-center pt-2">
        <button
          onClick={onCerrarMenu}
          aria-label="Cerrar menú"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#a3a3a3] hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <X size={20} aria-hidden />
        </button>
      </div>

      {/* Navegación */}
      <nav
        aria-label="Navegación principal"
        className="flex-1 min-h-0 overflow-y-auto px-0.5 lg:px-2 pt-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Avisos (notificaciones en tiempo real) */}
        <div className="pb-2 mb-2">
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
                    ring-2 ring-black ${hayUrgente ? 'bg-red-500 text-white' : 'bg-brand text-brand-ink'}`}
                >
                  {sinLeer > 9 ? '9+' : sinLeer}
                </span>
              )}
            </span>
            <span>Avisos</span>
          </button>
        </div>

        {agrupar(nav).map(([grupo, items], i) => (
          <div key={grupo} className={i > 0 ? 'mt-2' : ''}>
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
      <div className="px-0.5 lg:px-2 pt-2 pb-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-center py-1 px-1" title={perfil?.nombre || ''}>
          {cargando
            ? <div className="h-2 w-10 bg-white/10 rounded animate-pulse" />
            : <p className="max-w-full truncate text-[9.5px] lg:text-[10px] font-medium text-[#a3a3a3]">{primerNombre || '—'}</p>}
        </div>

        {/* Reloj */}
        <div className="flex justify-center py-3">
          <Reloj />
        </div>

        <button
          onClick={async () => { await logout() }}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className={`${ITEM_BASE} mt-1 hover:text-white hover:bg-rose-500/10 text-[#a3a3a3]`}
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
  const [menuAbierto, setMenuAbierto] = useState(false) // menú lateral en móvil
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

  const router = useRouter()
  const cfg = useConfig()
  const configLista = useConfigCargada()
  const esAdmin = perfil?.rol === 'admin'

  const avisos = useNotificaciones(perfil?.id ?? null)
  const alertas = useAlertasSistema(!!perfil)
  const totalSinLeer = avisos.sinLeer.length + alertas.nuevas.length
  const hayUrgente = avisos.hayUrgente || alertas.hayAlta

  // El panel de avisos se cierra al cambiar de página
  useEffect(() => { setAvisosAbiertos(false) }, [pathname])

  // El menú móvil se cierra al navegar, con Escape, y bloquea el scroll de la página mientras está abierto
  useEffect(() => { setMenuAbierto(false) }, [pathname])
  useEffect(() => {
    if (!menuAbierto) return
    const alTecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuAbierto(false) }
    document.addEventListener('keydown', alTecla)
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTecla)
      document.body.style.overflow = previo
    }
  }, [menuAbierto])

  // Configuración la ven todos los roles. Al vigilante solo se le muestran las secciones
  // que el admin dejó activas en Configuración → Permisos.
  const permitido = (href: string) => {
    if (!perfil || esAdmin) return true
    const clave = PERMISO_DE_RUTA[href]
    return !clave || cfg.permisos[clave]
  }
  const nav = [...NAV, ...NAV_ADMIN].filter(it => permitido(it.href))

  // Si entra por la dirección a una sección que no tiene permitida, vuelve al inicio
  useEffect(() => {
    if (!perfil || esAdmin || !configLista) return
    if (!permitido(pathname)) router.replace('/visitantes')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil, esAdmin, configLista, pathname, cfg.permisos])

  return (
    <>
      {/* Barra superior con hamburguesa — solo móvil */}
      <header
        className="md:hidden fixed top-0 inset-x-0 z-40 bg-black flex items-end gap-2 px-2 pb-1.5
          h-[var(--topbar-h)]"
      >
        <button
          onClick={() => setMenuAbierto(true)}
          aria-label={totalSinLeer > 0 ? `Abrir menú, ${totalSinLeer} avisos sin leer` : 'Abrir menú'}
          aria-expanded={menuAbierto}
          className="relative w-10 h-10 rounded-xl flex items-center justify-center text-white hover:bg-white/10 transition-colors"
        >
          <Menu size={22} aria-hidden />
          {totalSinLeer > 0 && (
            <span
              aria-hidden
              className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-black ${hayUrgente ? 'bg-red-500' : 'bg-brand'}`}
            />
          )}
        </button>
        <span className="pb-2.5 text-sm font-semibold text-white truncate">Parque de las Flores</span>
      </header>

      {/* Fondo oscuro tras el menú — solo móvil */}
      {menuAbierto && (
        <div
          onClick={() => setMenuAbierto(false)}
          aria-hidden
          className="md:hidden fixed inset-0 z-[45] bg-black/60 animate-in fade-in duration-200"
        />
      )}

      <aside
        aria-label="Menú lateral"
        className={`fixed top-0 left-0 h-dvh w-[5.5rem] md:w-[var(--rail-w)] z-50 overflow-hidden bg-black
          transition-[transform,visibility] duration-200 ease-out
          ${menuAbierto ? 'max-md:shadow-2xl' : 'max-md:-translate-x-full max-md:invisible'}`}
      >
        <PanelMenu
          pathname={pathname}
          nav={nav}
          perfil={perfil}
          cargando={cargando}
          sinLeer={totalSinLeer}
          hayUrgente={hayUrgente}
          avisosAbiertos={avisosAbiertos}
          onAvisos={() => { setMenuAbierto(false); setAvisosAbiertos(a => !a) }}
          onCerrarMenu={() => setMenuAbierto(false)}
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
        alertas={alertas.alertas}
        alertasNuevas={alertas.nuevas}
        onVerAlertas={alertas.marcarVistas}
      />

      <AvisoEmergente
        aviso={avisos.nueva}
        onAbrir={() => { avisos.cerrarAviso(); setAvisosAbiertos(true) }}
        onCerrar={avisos.cerrarAviso}
      />
    </>
  )
}
