'use client'

import { useEffect } from 'react'

// Registra el service worker (public/sw.js) apenas carga la app. Es lo que
// le falta a Chrome para considerar el sitio instalable como PWA en
// Android — sin esto, el navegador no ofrece "Instalar app".
export function SWRegister() {
    useEffect(() => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {
                // Silencioso: si falla (ej. en desarrollo local sin HTTPS),
                // la app sigue funcionando normal, solo no será instalable.
            })
        }
    }, [])

    return null
}