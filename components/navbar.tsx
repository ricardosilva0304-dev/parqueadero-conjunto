'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'
import { Button } from '@/components/ui/button'
import { LogOut, Car, Users, LayoutDashboard, BarChart3, Settings } from 'lucide-react'

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, soloAdmin: false },
  { href: '/visitantes', label: 'Visitantes', icon: Car, soloAdmin: false },
  { href: '/residentes', label: 'Residentes', icon: Users, soloAdmin: false },
  { href: '/reportes', label: 'Reportes', icon: BarChart3, soloAdmin: false },
  { href: '/configuracion', label: 'Config', icon: Settings, soloAdmin: true },
]

export function Navbar({ user }: { user: any }) {
  const pathname = usePathname()
  const isAdmin = user?.rol === 'admin'

  return (
    <nav className="border-b bg-white/80 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">

        {/* Logo */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="bg-primary p-1.5 rounded-lg">
            <Car className="text-white h-5 w-5" />
          </div>
          <span className="font-bold text-lg tracking-tight hidden sm:block">
            Parqueadero<span className="text-primary">Pro</span>
          </span>
        </div>

        {/* Links de navegación */}
        <div className="flex items-center gap-1">
          {NAV_ITEMS.filter(item => !item.soloAdmin || isAdmin).map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href}>
                <Button
                  variant={active ? 'secondary' : 'ghost'}
                  size="sm"
                  className={`gap-2 ${active ? 'font-bold' : 'text-slate-600'}`}
                >
                  <Icon size={15} />
                  <span className="hidden md:inline">{label}</span>
                </Button>
              </Link>
            )
          })}
        </div>

        {/* Usuario + logout */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex flex-col items-end">
            <p className="text-sm font-semibold leading-none text-slate-800">{user?.nombre}</p>
            <p className="text-xs text-muted-foreground capitalize mt-0.5">{user?.rol}</p>
          </div>
          <Button variant="outline" size="icon" onClick={() => logout()} title="Cerrar Sesión">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </nav>
  )
}