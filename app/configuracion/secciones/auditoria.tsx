'use client'
import { useCallback, useEffect, useState } from 'react'
import { ScrollText, ChevronLeft, ChevronRight } from 'lucide-react'
import { getAuditoria, type FilaAuditoria } from '../actions'
import { fmtCol } from '@/lib/utils'
import { Tarjeta, Campo, inputCls, Vacio } from '../ui'

const ETIQUETAS: Record<string, string> = {
  config_tarifas: 'Cambió las tarifas', config_conjunto: 'Actualizó los datos del conjunto', config_permisos: 'Cambió los permisos del vigilante',
  config_alertas: 'Cambió las alertas', config_seguridad: 'Cambió la seguridad', config_impresion: 'Cambió la impresión', config_capacidad: 'Cambió la capacidad',
  config_marca: 'Cambió el color de la aplicación', config_tema: 'Cambió el horario del tema', config_tema_modo: 'Cambió el modo del tema',
  turno_vigilante: 'Cambió el turno de un vigilante', activar_vigilante: 'Activó un vigilante', desactivar_vigilante: 'Desactivó un vigilante',
  crear_vigilante: 'Creó un vigilante', editar_vigilante: 'Editó un vigilante', eliminar_vigilante: 'Eliminó un vigilante',
  cambiar_password: 'Cambió una contraseña', importar_apartamentos: 'Importó apartamentos', importar_vehiculos: 'Importó vehículos', limpiar_datos: 'Limpió datos antiguos',
}
const etiqueta = (a: string) => ETIQUETAS[a] ?? (a.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()))

function resumen(d: any): string {
  if (!d || typeof d !== 'object') return ''
  return Object.entries(d).slice(0, 6).map(([k, v]) => {
    const val = typeof v === 'object' && v !== null ? JSON.stringify(v).slice(0, 60) : String(v ?? '—')
    return `${k.replace(/_/g, ' ')}: ${val.length > 48 ? val.slice(0, 48) + '…' : val}`
  }).join(' · ')
}

export default function SeccionAuditoria() {
  const [accion, setAccion] = useState('')
  const [desde, setDesde] = useState(''); const [hasta, setHasta] = useState('')
  const [pagina, setPagina] = useState(0)
  const [filas, setFilas] = useState<FilaAuditoria[] | null>(null)
  const [total, setTotal] = useState(0)
  const [acciones, setAcciones] = useState<string[]>([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setFilas(null)
    const r = await getAuditoria({ accion: accion || undefined, desde: desde || undefined, hasta: hasta || undefined, pagina })
    setFilas(r.filas); setTotal(r.total); setError(r.error ?? '')
    if (r.acciones.length) setAcciones(r.acciones)
  }, [accion, desde, hasta, pagina])
  useEffect(() => { cargar() }, [cargar])

  const porPagina = 40
  const paginas = Math.max(1, Math.ceil(total / porPagina))

  return (
    <Tarjeta titulo="Auditoría" icono={ScrollText} descripcion="Registro de lo que se cambia en la aplicación: quién, cuándo y qué. Sirve para aclarar cualquier diferencia.">
      <div className="grid sm:grid-cols-3 gap-3 mb-4">
        <Campo etiqueta="Acción">
          <select className={inputCls} value={accion} onChange={e => { setPagina(0); setAccion(e.target.value) }}>
            <option value="">Todas</option>{acciones.map(a => <option key={a} value={a}>{etiqueta(a)}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Desde"><input type="date" className={inputCls} value={desde} onChange={e => { setPagina(0); setDesde(e.target.value) }} /></Campo>
        <Campo etiqueta="Hasta"><input type="date" className={inputCls} value={hasta} onChange={e => { setPagina(0); setHasta(e.target.value) }} /></Campo>
      </div>
      {error && <p role="alert" className="text-xs font-bold text-red-500 mb-3">{error}</p>}

      {filas === null ? (
        <div className="space-y-2" aria-busy="true">{[1, 2, 3, 4, 5].map(i => <div key={i} className="h-14 rounded-xl bg-surface-3 animate-pulse" />)}</div>
      ) : filas.length === 0 ? <Vacio icono={ScrollText} texto="No hay movimientos con esos filtros." /> : (
        <ul className="divide-y divide-line-soft rounded-2xl border border-line-soft overflow-hidden">
          {filas.map(f => (
            <li key={f.id} className="px-4 py-3 grid sm:grid-cols-[10rem_9rem_minmax(0,1fr)] gap-x-4 gap-y-1">
              <span className="text-xs font-semibold text-muted-ink tabular-nums">{fmtCol(f.created_at, { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              <span className="text-xs font-bold text-ink-2 truncate">{f.usuario_nombre}</span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-ink">{etiqueta(f.accion)}</p>
                {resumen(f.detalle) && <p className="text-[11px] text-muted-ink break-words leading-snug mt-0.5">{resumen(f.detalle)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-ink">{total.toLocaleString()} movimiento{total === 1 ? '' : 's'}</p>
        <div className="flex items-center gap-2">
          <button onClick={() => setPagina(p => Math.max(0, p - 1))} disabled={pagina === 0} aria-label="Página anterior" className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-ink-2 hover:bg-surface-2 disabled:opacity-40"><ChevronLeft size={16} /></button>
          <span className="text-xs font-bold text-ink-2 tabular-nums">{pagina + 1} / {paginas}</span>
          <button onClick={() => setPagina(p => Math.min(paginas - 1, p + 1))} disabled={pagina >= paginas - 1} aria-label="Página siguiente" className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-ink-2 hover:bg-surface-2 disabled:opacity-40"><ChevronRight size={16} /></button>
        </div>
      </div>
    </Tarjeta>
  )
}
