import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import { ThemeSync } from "@/components/theme-sync"

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Parqueadero Parque de las Flores",
  description: "Sistema de gestión de parqueadero residencial",
  // ✅ FIX: 'viewport' eliminado de aquí — en Next.js 15 ya no va dentro
  // de metadata. Se exporta por separado abajo como 'viewport'.
}

// ✅ FIX: Export separado requerido por Next.js 15+
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
}

// Script bloqueante que decide el tema ANTES de la primera pintura,
// para evitar el parpadeo (FOUC) de claro→oscuro al cargar. Calcula
// la hora de Colombia (UTC-5 fijo, sin horario de verano) de forma
// independiente a la lógica de lib/theme.ts porque corre fuera del
// bundle de React (no puede importarla).
const THEME_INIT_SCRIPT = `
(function () {
  try {
    var COL_OFFSET_MS = -5 * 60 * 60 * 1000;
    var horaColombia = new Date(Date.now() + COL_OFFSET_MS).getUTCHours();
    var esOscuro = horaColombia >= 18 || horaColombia < 6;
    if (esOscuro) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-background" suppressHydrationWarning>
        <ThemeSync />
        {children}
      </body>
    </html>
  )
}