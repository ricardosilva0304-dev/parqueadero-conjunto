// Lectura y escritura sencilla de CSV (para importar/exportar desde Excel).
// Detecta coma o punto y coma, respeta comillas y quita tildes de los encabezados.

export function detectarSeparador(texto: string): ',' | ';' | '\t' {
  const primera = texto.split(/\r?\n/, 1)[0] ?? ''
  const cuenta = (c: string) => (primera.match(new RegExp(c === '\t' ? '\t' : `\\${c}`, 'g')) || []).length
  const [pc, co, tab] = [cuenta(';'), cuenta(','), cuenta('\t')]
  return tab > pc && tab > co ? '\t' : pc > co ? ';' : ','
}

export function parsearCSV(texto: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, '')
  const sep = detectarSeparador(limpio)
  const filas: string[][] = []
  let fila: string[] = [], campo = '', comillas = false
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') { campo += '"'; i++ }
      else if (c === '"') comillas = false
      else campo += c
    } else if (c === '"') comillas = true
    else if (c === sep) { fila.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++
      fila.push(campo); campo = ''
      if (fila.some(x => x.trim() !== '')) filas.push(fila)
      fila = []
    } else campo += c
  }
  fila.push(campo)
  if (fila.some(x => x.trim() !== '')) filas.push(fila)
  return filas
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/** Convierte las filas en objetos usando el encabezado; `alias` mapea nombres alternativos de columna */
export function filasAObjetos(filas: string[][], alias: Record<string, string[]>): Record<string, string>[] {
  if (filas.length < 2) return []
  const cab = filas[0].map(sinTildes)
  const indice: Record<string, number> = {}
  for (const [campo, nombres] of Object.entries(alias)) {
    const i = cab.findIndex(c => nombres.map(sinTildes).includes(c))
    if (i >= 0) indice[campo] = i
  }
  return filas.slice(1).map(f => {
    const o: Record<string, string> = {}
    for (const campo of Object.keys(alias)) o[campo] = indice[campo] !== undefined ? (f[indice[campo]] ?? '').trim() : ''
    return o
  })
}

export function aCSV(encabezados: string[], filas: (string | number | boolean | null | undefined)[][]): string {
  const celda = (v: any) => {
    const t = v === null || v === undefined ? '' : String(v)
    return /[",\n\r;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return '\uFEFF' + [encabezados, ...filas].map(f => f.map(celda).join(',')).join('\n')
}

export function descargarCSV(nombre: string, contenido: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8;' }))
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
