import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#f5f5f5]">{children}</body>
    </html>
  )
}