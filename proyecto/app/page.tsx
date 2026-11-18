import { redirect } from 'next/navigation'

// "Resumen" se fusionó con "Visitantes": los totales del día y del mes
// ahora viven ahí. Esta ruta se conserva solo para no romper enlaces o
// marcadores viejos que apunten a "/".
export default function RootPage() {
  redirect('/visitantes')
}
