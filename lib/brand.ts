// Color de marca de la aplicación. El admin lo elige en Configuración → Apariencia.
// Los colores viven como variables CSS (--color-brand…, ver app/globals.css); aquí se
// sobreescriben con una hoja de estilos inyectada, así toda la interfaz cambia a la vez.

export type PresetMarca = {
  clave: string
  nombre: string
  brand: string; brand2: string; brand3: string; ink: string
  emberClaro: string; emberOscuro: string
  tintClaro: [string, string, string]
  tintOscuro: string // r g b
}

export const PRESETS_MARCA: PresetMarca[] = [
  { clave: 'cian', nombre: 'Cian', brand: '#22d3ee', brand2: '#3b82f6', brand3: '#0ea5e9', ink: '#03131f', emberClaro: '#0369a1', emberOscuro: '#67e8f9', tintClaro: ['#e8f7ff', '#d3efff', '#b6e3fb'], tintOscuro: '34 211 238' },
  { clave: 'azul', nombre: 'Azul', brand: '#60a5fa', brand2: '#2563eb', brand3: '#3b82f6', ink: '#04122b', emberClaro: '#1d4ed8', emberOscuro: '#93c5fd', tintClaro: ['#eaf2ff', '#d8e7ff', '#bad3ff'], tintOscuro: '96 165 250' },
  { clave: 'violeta', nombre: 'Violeta', brand: '#a78bfa', brand2: '#7c3aed', brand3: '#8b5cf6', ink: '#140a2e', emberClaro: '#6d28d9', emberOscuro: '#c4b5fd', tintClaro: ['#f1ecff', '#e4dbff', '#cdbfff'], tintOscuro: '167 139 250' },
  { clave: 'esmeralda', nombre: 'Esmeralda', brand: '#34d399', brand2: '#059669', brand3: '#10b981', ink: '#03140d', emberClaro: '#047857', emberOscuro: '#6ee7b7', tintClaro: ['#e6faf1', '#cff5e3', '#a9ebcf'], tintOscuro: '52 211 153' },
  { clave: 'naranja', nombre: 'Naranja', brand: '#ffb020', brand2: '#ff7a2f', brand3: '#ff6a13', ink: '#2a1600', emberClaro: '#c2600a', emberOscuro: '#ffb454', tintClaro: ['#fff3df', '#ffe9d2', '#ffe4b3'], tintOscuro: '255 176 32' },
  { clave: 'rosa', nombre: 'Rosa', brand: '#fb7185', brand2: '#e11d48', brand3: '#f43f5e', ink: '#2a0510', emberClaro: '#be123c', emberOscuro: '#fda4af', tintClaro: ['#ffeef1', '#ffdde3', '#ffc2cc'], tintOscuro: '251 113 133' },
]

export const MARCA_POR_DEFECTO = 'cian'
export const MARCA_STORAGE_KEY = 'marca-color'

export function presetDe(clave: string): PresetMarca {
  return PRESETS_MARCA.find(p => p.clave === clave) ?? PRESETS_MARCA[0]
}

/** Hoja de estilos con las variables de color de un preset */
export function cssDeMarca(clave: string): string {
  const p = presetDe(clave)
  return `:root{--color-brand:${p.brand};--color-brand-2:${p.brand2};--color-brand-3:${p.brand3};--color-brand-ink:${p.ink};` +
    `--color-ember:${p.emberClaro};--color-tint-amber:${p.tintClaro[0]};--color-tint-amber-2:${p.tintClaro[1]};--color-tint-amber-line:${p.tintClaro[2]}}` +
    `.dark{--color-ember:${p.emberOscuro};--color-tint-amber:rgb(${p.tintOscuro} / 0.12);--color-tint-amber-2:rgb(${p.tintOscuro} / 0.2);--color-tint-amber-line:rgb(${p.tintOscuro} / 0.3)}`
}

const ID_ESTILO = 'marca-css'

/** Aplica el color de marca en la página (y lo recuerda para el siguiente arranque) */
export function aplicarMarca(clave: string) {
  if (typeof document === 'undefined') return
  const css = cssDeMarca(clave)
  let el = document.getElementById(ID_ESTILO) as HTMLStyleElement | null
  if (!el) { el = document.createElement('style'); el.id = ID_ESTILO; document.head.appendChild(el) }
  if (el.textContent !== css) el.textContent = css
  try { localStorage.setItem(MARCA_STORAGE_KEY, clave) } catch { /* noop */ }
}

/** Script para <head>: aplica la marca recordada antes de pintar (evita el parpadeo de color) */
export const SCRIPT_MARCA_INICIAL = `(function(){try{
var m=${JSON.stringify(Object.fromEntries(PRESETS_MARCA.map(p => [p.clave, cssDeMarca(p.clave)])))};
var k=localStorage.getItem('${MARCA_STORAGE_KEY}');
if(k&&k!=='${MARCA_POR_DEFECTO}'&&m[k]){var s=document.createElement('style');s.id='${ID_ESTILO}';s.textContent=m[k];document.head.appendChild(s)}
}catch(e){}})();`
