// Service worker mínimo — necesario para que Chrome ofrezca "Instalar app"
// en Android. Chrome exige un service worker registrado CON un manejador
// de "fetch" como parte de sus criterios de instalabilidad; sin esto, el
// navegador no muestra la opción real de instalación (o solo ofrece un
// acceso directo genérico en vez de instalar la app).
//
// A propósito NO cacheamos nada acá: esta es una app dinámica (datos en
// vivo de Supabase, JS con nombres de archivo que cambian en cada
// despliegue), así que cachear agresivamente arriesgaría mostrar datos
// viejos o romper la app después de una actualización. Este SW solo deja
// pasar las peticiones directo a la red.

self.addEventListener('install', () => {
    // Activa esta versión del SW de inmediato, sin esperar a que se
    // cierren las pestañas abiertas con la versión anterior.
    self.skipWaiting()
})

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
    // Dejamos pasar todo tal cual a la red. Este manejador solo necesita
    // existir para cumplir el criterio de instalabilidad de Chrome.
    event.respondWith(fetch(event.request))
})