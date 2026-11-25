'use client'
// Configuración del administrador: un menú de secciones y la sección elegida.

import { useEffect, useState } from 'react'
import {
  Settings, Building2, Wallet, Users, ShieldCheck, BellRing, Lock, ScrollText, Printer, Database, Gauge, Palette,
} from 'lucide-react'
import { Sidebar } from '@/components/sidebar'
import SeccionConjunto from './secciones/conjunto'
import SeccionTarifas from './secciones/tarifas'
import SeccionPersonal from './secciones/personal'
import SeccionPermisos from './secciones/permisos'
import SeccionAlertas from './secciones/alertas'
import SeccionSeguridad from './secciones/seguridad'
import SeccionAuditoria from './secciones/auditoria'
import SeccionImpresion from './secciones/impresion'
import SeccionDatos from './secciones/datos'
import SeccionCapacidad from './secciones/capacidad'
import SeccionApariencia from './secciones/apariencia'

const SECCIONES = [
  { id: 'conjunto', label: 'Conjunto y recibo', desc: 'Nombre, NIT, logo y mensaje del recibo', icon: Building2, Comp: SeccionConjunto },
  { id: 'tarifas', label: 'Tarifas', desc: 'Cobro, gracia, tope y simulador', icon: Wallet, Comp: SeccionTarifas },
  { id: 'personal', label: 'Personal', desc: 'Vigilantes y turnos', icon: Users, Comp: SeccionPersonal },
  { id: 'permisos', label: 'Permisos', desc: 'Qué puede hacer el vigilante', icon: ShieldCheck, Comp: SeccionPermisos },
  { id: 'alertas', label: 'Alertas', desc: 'Reglas y avisos del sistema', icon: BellRing, Comp: SeccionAlertas },
  { id: 'seguridad', label: 'Seguridad', desc: 'Sesión, intentos y contraseñas', icon: Lock, Comp: SeccionSeguridad },
  { id: 'auditoria', label: 'Auditoría', desc: 'Quién cambió qué', icon: ScrollText, Comp: SeccionAuditoria },
  { id: 'impresion', label: 'Impresión', desc: 'Impresora, papel y copias', icon: Printer, Comp: SeccionImpresion },
  { id: 'datos', label: 'Datos', desc: 'Importar, exportar y limpiar', icon: Database, Comp: SeccionDatos },
  { id: 'capacidad', label: 'Capacidad', desc: 'Cupos de visitantes', icon: Gauge, Comp: SeccionCapacidad },
  { id: 'apariencia', label: 'Apariencia', desc: 'Color y tema', icon: Palette, Comp: SeccionApariencia },
] as const

export default function ConfiguracionAdmin() {
  const [id, setId] = useState<(typeof SECCIONES)[number]['id']>('conjunto')

  // La sección elegida queda en la dirección (#tarifas), así sobrevive a recargar la página
  useEffect(() => {
    const h = window.location.hash.replace('#', '')
    if (SECCIONES.some(s => s.id === h)) setId(h as any)
  }, [])
  const elegir = (nuevo: typeof id) => {
    setId(nuevo)
    history.replaceState(null, '', `#${nuevo}`)
    window.scrollTo({ top: 0 })
  }

  const actual = SECCIONES.find(s => s.id === id)!
  const Comp = actual.Comp

  return (
    <div className="min-h-dvh bg-app">
      <Sidebar />
      <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
        <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">
          <header className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember"><Settings size={13} aria-hidden /> Administrador</p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Configuración</h1>
            <p className="mt-2 text-sm text-muted-ink">{actual.label} · {actual.desc}</p>
          </header>

          <div className="flex flex-col lg:flex-row lg:items-start gap-4">
            <nav aria-label="Secciones de configuración"
              className="lg:w-60 xl:w-64 lg:shrink-0 lg:sticky lg:top-4
                max-lg:sticky max-lg:top-[var(--topbar-h)] max-lg:z-20 max-lg:-mx-3 max-lg:px-3 sm:max-lg:-mx-5 sm:max-lg:px-5 max-lg:py-2 max-lg:bg-app/90 max-lg:backdrop-blur-md">
              <ul className="flex lg:flex-col gap-1.5 overflow-x-auto scrollbar-none lg:overflow-visible lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-2">
                {SECCIONES.map(s => {
                  const activo = s.id === id
                  return (
                    <li key={s.id} className="shrink-0 lg:shrink">
                      <button onClick={() => elegir(s.id)} aria-current={activo ? 'page' : undefined}
                        className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap text-left transition-all
                          ${activo ? 'bg-header text-white shadow-sm' : 'text-ink-2 bg-surface-2 lg:bg-transparent hover:bg-surface-3'}`}>
                        <s.icon size={16} className={activo ? 'text-brand' : 'text-muted-ink'} aria-hidden />
                        {s.label}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </nav>

            <div className="flex-1 min-w-0" key={id}><Comp /></div>
          </div>
        </main>
      </div>
    </div>
  )
}
