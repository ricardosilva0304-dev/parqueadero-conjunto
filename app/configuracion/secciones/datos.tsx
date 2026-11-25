'use client'
import { useRef, useState } from 'react'
import { Database, Download, Upload, FileSpreadsheet, Trash2, AlertTriangle } from 'lucide-react'
import { parsearCSV, filasAObjetos, aCSV, descargarCSV } from '@/lib/csv'
import { hoyCol } from '@/lib/utils'
import {
  exportarDatos, importarApartamentos, importarVehiculos, limpiarRegistros,
  type FilaImportAptos, type FilaImportVeh,
} from '../actions'
import { Tarjeta, Campo, inputCls, useGuardado, MensajeEstado, BotonGuardar, BotonSecundario } from '../ui'

const ALIAS_APTOS = {
  torre: ['torre'], numero: ['apto', 'apartamento', 'numero', 'no', 'n'],
  titular_nombre: ['titular', 'nombre', 'propietario', 'nombre_titular', 'titular_nombre'],
  titular_telefono: ['telefono', 'celular', 'tel', 'titular_telefono'], titular_tipo: ['tipo', 'relacion', 'titular_tipo'],
}
const ALIAS_VEH = {
  torre: ['torre'], numero: ['apto', 'apartamento', 'numero'], placa: ['placa'],
  tipo: ['tipo', 'tipo_vehiculo'], marca: ['marca', 'descripcion'], color: ['color'], relacion: ['relacion'],
}

function Exportar() {
  const [cargando, setCargando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [desde, setDesde] = useState(''); const [hasta, setHasta] = useState('')

  const bajar = async (tipo: 'apartamentos' | 'vehiculos' | 'registros') => {
    setCargando(tipo); setError('')
    const { filas, error } = await exportarDatos(tipo, desde || undefined, hasta || undefined)
    setCargando(null)
    if (error) return setError(error)
    if (filas.length === 0) return setError('No hay datos para exportar.')
    const claves = Object.keys(filas[0])
    const celdas = filas.map(f => claves.map(k => {
      const v = f[k]
      if (k === 'miembros' && Array.isArray(v)) return v.map((m: any) => m.nombre).filter(Boolean).join(' | ')
      return typeof v === 'object' && v !== null ? JSON.stringify(v) : v
    }))
    descargarCSV(`${tipo}_${hoyCol()}.csv`, aCSV(claves.map(k => k === 'miembros' ? 'familiares' : k), celdas))
  }

  return (
    <Tarjeta titulo="Exportar" icono={Download} descripcion="Descarga una copia en CSV (se abre en Excel).">
      <div className="grid sm:grid-cols-3 gap-3">
        <BotonSecundario onClick={() => bajar('apartamentos')} disabled={!!cargando}><FileSpreadsheet size={15} /> {cargando === 'apartamentos' ? 'Preparando…' : 'Propietarios'}</BotonSecundario>
        <BotonSecundario onClick={() => bajar('vehiculos')} disabled={!!cargando}><FileSpreadsheet size={15} /> {cargando === 'vehiculos' ? 'Preparando…' : 'Vehículos'}</BotonSecundario>
        <BotonSecundario onClick={() => bajar('registros')} disabled={!!cargando}><FileSpreadsheet size={15} /> {cargando === 'registros' ? 'Preparando…' : 'Registros'}</BotonSecundario>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 max-w-md">
        <Campo etiqueta="Registros desde"><input type="date" className={inputCls} value={desde} onChange={e => setDesde(e.target.value)} /></Campo>
        <Campo etiqueta="Hasta"><input type="date" className={inputCls} value={hasta} onChange={e => setHasta(e.target.value)} /></Campo>
      </div>
      <p className="mt-1.5 text-[11px] text-muted-ink">Las fechas solo aplican a los registros de entradas y salidas. Sin fechas se exporta todo.</p>
      {error && <p role="alert" className="mt-3 text-xs font-bold text-red-500">{error}</p>}
    </Tarjeta>
  )
}

function Importar() {
  const [tipo, setTipo] = useState<'apartamentos' | 'vehiculos'>('apartamentos')
  const [filas, setFilas] = useState<Record<string, string>[]>([])
  const [archivo, setArchivo] = useState('')
  const [resultado, setResultado] = useState<{ ok: string; errores: string[] } | null>(null)
  const [errorArchivo, setErrorArchivo] = useState('')
  const g = useGuardado()
  const input = useRef<HTMLInputElement>(null)

  const plantilla = () => {
    descargarCSV(`plantilla_${tipo}.csv`, tipo === 'apartamentos'
      ? aCSV(['torre', 'apto', 'titular', 'telefono', 'tipo'], [['5', '101', 'MARIA PEREZ', '3001234567', 'propietario'], ['5', '102', 'JUAN GOMEZ', '3109876543', 'arrendatario']])
      : aCSV(['torre', 'apto', 'placa', 'tipo', 'marca', 'color', 'relacion'], [['5', '101', 'ABC123', 'carro', 'Mazda', 'Rojo', 'propietario'], ['5', '102', 'XYZ98A', 'moto', 'Yamaha', 'Negro', 'arrendatario']]))
  }

  const leer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    setResultado(null); setErrorArchivo('')
    const objs = filasAObjetos(parsearCSV(await f.text()), tipo === 'apartamentos' ? ALIAS_APTOS : ALIAS_VEH)
    if (objs.length === 0) { setFilas([]); setArchivo(''); return setErrorArchivo('No se encontraron filas. Guarda el archivo como «CSV UTF-8» y usa la plantilla como guía.') }
    setFilas(objs); setArchivo(f.name)
  }

  const importar = () => g.ejecutar(async () => {
    if (tipo === 'apartamentos') {
      const r = await importarApartamentos(filas as unknown as FilaImportAptos[])
      if (r.error) return { error: r.error }
      setResultado({ ok: `${r.creados} apartamentos nuevos y ${r.actualizados} actualizados.`, errores: r.errores })
    } else {
      const r = await importarVehiculos(filas as unknown as FilaImportVeh[])
      if (r.error) return { error: r.error }
      setResultado({ ok: `${r.creados} vehículos creados con su QR.`, errores: r.errores })
    }
    setFilas([]); setArchivo('')
  }, 'Importación terminada')

  const cols = tipo === 'apartamentos' ? ['torre', 'numero', 'titular_nombre', 'titular_telefono', 'titular_tipo'] : ['torre', 'numero', 'placa', 'tipo', 'marca', 'color', 'relacion']

  return (
    <Tarjeta titulo="Importar desde Excel" icono={Upload} descripcion="Carga muchos propietarios o vehículos de una vez. En Excel usa «Guardar como → CSV UTF-8».">
      <div role="tablist" aria-label="Qué importar" className="grid grid-cols-2 gap-0.5 bg-surface-2 border border-line rounded-xl p-1 max-w-sm">
        {([['apartamentos', 'Propietarios'], ['vehiculos', 'Vehículos']] as const).map(([v, l]) => (
          <button key={v} role="tab" aria-selected={tipo === v} onClick={() => { setTipo(v); setFilas([]); setArchivo(''); setResultado(null); setErrorArchivo('') }}
            className={`py-2.5 rounded-lg text-sm font-bold transition-all ${tipo === v ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}>{l}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <BotonSecundario onClick={plantilla}><Download size={14} /> Descargar plantilla</BotonSecundario>
        <BotonSecundario onClick={() => input.current?.click()}><Upload size={14} /> Elegir archivo CSV</BotonSecundario>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={leer} />
      </div>
      <p className="mt-2 text-[11px] text-muted-ink">
        {tipo === 'apartamentos'
          ? 'Columnas: torre, apto, titular, telefono, tipo. Si el apartamento ya existe se actualiza el titular y se conservan sus familiares.'
          : 'Columnas: torre, apto, placa, tipo (carro/moto/bicicleta), marca, color, relacion. Las placas repetidas se omiten. Cada vehículo recibe su QR.'}
      </p>
      {errorArchivo && <p role="alert" className="mt-3 text-xs font-bold text-red-500">{errorArchivo}</p>}

      {filas.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-bold text-ink">{archivo}: <span className="text-ember">{filas.length} filas</span> listas para importar</p>
          <div className="overflow-x-auto rounded-xl border border-line-soft">
            <table className="w-full text-xs">
              <thead className="bg-surface-2 text-[10px] uppercase tracking-wider text-muted-ink"><tr>{cols.map(c => <th key={c} className="px-3 py-2 text-left font-extrabold whitespace-nowrap">{c.replace('titular_', '')}</th>)}</tr></thead>
              <tbody className="divide-y divide-line-soft">
                {filas.slice(0, 8).map((f, i) => <tr key={i}>{cols.map(c => <td key={c} className="px-3 py-2 whitespace-nowrap text-ink-2">{f[c] || <span className="text-fainter">—</span>}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {filas.length > 8 && <p className="text-[11px] text-muted-ink">Se muestran las primeras 8 de {filas.length}.</p>}
          <div className="flex items-center gap-3 flex-wrap">
            <BotonGuardar cargando={g.cargando} onClick={importar} texto={`Importar ${filas.length} filas`} />
            <BotonSecundario onClick={() => { setFilas([]); setArchivo('') }}>Cancelar</BotonSecundario>
          </div>
        </div>
      )}
      <div className="mt-3"><MensajeEstado mensaje={g.mensaje} /></div>
      {resultado && (
        <div className="mt-3 rounded-xl border border-line-soft bg-surface-2 p-3.5">
          <p className="text-sm font-bold text-ink">{resultado.ok}</p>
          {resultado.errores.length > 0 && (
            <>
              <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-red-500">{resultado.errores.length} fila{resultado.errores.length === 1 ? '' : 's'} con problemas</p>
              <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-muted-ink space-y-0.5 list-disc pl-4">{resultado.errores.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </Tarjeta>
  )
}

function Limpieza() {
  const [fecha, setFecha] = useState('')
  const [conteo, setConteo] = useState<{ cantidad: number; accesosQr: number } | null>(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [listo, setListo] = useState('')

  const contar = async () => {
    setCargando(true); setError(''); setListo(''); setConteo(null)
    const r = await limpiarRegistros(fecha, null)
    setCargando(false)
    if (r.error) return setError(r.error)
    setConteo({ cantidad: r.cantidad, accesosQr: r.accesosQr })
  }
  const borrar = async () => {
    setCargando(true); setError('')
    const r = await limpiarRegistros(fecha, texto)
    setCargando(false)
    if (r.error) return setError(r.error)
    setListo(`Se eliminaron ${r.cantidad} registros y ${r.accesosQr} accesos QR.`); setConteo(null); setTexto('')
  }

  return (
    <Tarjeta titulo="Limpiar datos antiguos" icono={Trash2} descripcion="Elimina registros de salidas y accesos QR anteriores a una fecha (por ejemplo, los datos de prueba). No se puede deshacer: exporta antes una copia.">
      <div className="flex items-end gap-3 flex-wrap">
        <Campo etiqueta="Eliminar lo anterior a" className="w-full sm:w-56"><input type="date" className={inputCls} value={fecha} max={hoyCol()} onChange={e => { setFecha(e.target.value); setConteo(null); setError(''); setListo('') }} /></Campo>
        <BotonSecundario onClick={contar} disabled={!fecha || cargando}>{cargando && !conteo ? 'Contando…' : 'Ver cuántos son'}</BotonSecundario>
      </div>
      {error && <p role="alert" className="mt-3 text-xs font-bold text-red-500">{error}</p>}
      {listo && <p role="status" className="mt-3 text-sm font-bold text-emerald-600 dark:text-emerald-400">{listo}</p>}
      {conteo && (
        <div className="mt-4 rounded-2xl border border-red-100 bg-red-50 p-4 space-y-3">
          <p className="flex items-start gap-2 text-sm font-bold text-red-600 dark:text-red-300"><AlertTriangle size={16} className="shrink-0 mt-0.5" />
            Se eliminarían {conteo.cantidad} registros y {conteo.accesosQr} accesos QR anteriores al {fecha.split('-').reverse().join('/')}.</p>
          {conteo.cantidad + conteo.accesosQr > 0 && (
            <div className="flex items-end gap-3 flex-wrap">
              <Campo etiqueta="Escribe ELIMINAR para confirmar" className="w-full sm:w-64"><input className={inputCls} value={texto} onChange={e => setTexto(e.target.value)} placeholder="ELIMINAR" autoComplete="off" /></Campo>
              <BotonSecundario peligro disabled={texto !== 'ELIMINAR' || cargando} onClick={borrar}><Trash2 size={14} /> Eliminar definitivamente</BotonSecundario>
            </div>
          )}
        </div>
      )}
    </Tarjeta>
  )
}

export default function SeccionDatos() {
  return (
    <div className="space-y-4">
      <div className="grid xl:grid-cols-2 gap-4 items-start"><Exportar /><Importar /></div>
      <Limpieza />
    </div>
  )
}
