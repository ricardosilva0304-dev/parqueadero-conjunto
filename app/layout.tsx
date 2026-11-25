import type { Metadata, Viewport } from "next"
import { Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"
import { SWRegister } from "@/components/sw-register"
import { ThemeSync } from "@/components/theme-sync"
import { SCRIPT_TEMA_INICIAL } from "@/lib/theme"
import { SCRIPT_MARCA_INICIAL } from "@/lib/brand"
import { SCRIPT_PREFS_INICIAL } from "@/lib/prefs"
import { PrefsSync } from "@/components/prefs-sync"
import { InactividadGuard } from "@/components/inactividad-guard"

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" })

export const metadata: Metadata = {
  title: "Parqueadero Parque de las Flores",
  description: "Sistema de gestión de parqueadero residencial",
  // ✅ FIX: 'viewport' eliminado de aquí — en Next.js 15 ya no va dentro
  // de metadata. Se exporta por separado abajo como 'viewport'.
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
  },
}

// ✅ FIX: Export separado requerido por Next.js 15+
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0A0A0A",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: el script de <head> y ThemeSync agregan la clase `dark` antes/después de hidratar.
    <html lang="es" suppressHydrationWarning className={`${jakarta.variable} h-full antialiased`}>
      <head>
        {/* Aplica el tema antes de pintar para evitar el destello claro → oscuro */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA_INICIAL }} />
        {/* Color de marca y preferencias del dispositivo (tamaño de letra, contraste…) */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_MARCA_INICIAL }} />
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_PREFS_INICIAL }} />
      </head>
      <body className="min-h-full bg-app text-ink">
        {children}
        <ThemeSync />
        <PrefsSync />
        <InactividadGuard />
        <SWRegister />
      </body>
    </html>
  )
}