import { createClient } from '@/lib/supabase/server'
import { Navbar } from '@/components/navbar'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Car, Bike, CheckCircle2, XCircle } from 'lucide-react'
import ParkingGrid from '@/components/parking-grid' // Vamos a mover la grilla aquí

export default async function DashboardPage() {
  const supabase = await createClient()

  // 1. Obtener usuario y su perfil
  const { data: { user } } = await supabase.auth.getUser()
  const { data: perfil } = await supabase
    .from('perfiles')
    .select('*')
    .eq('id', user?.id)
    .single()

  // 2. Obtener estadísticas iniciales
  const { data: parqueaderos } = await supabase.from('parqueaderos').select('*')

  const total = parqueaderos?.length || 0
  const ocupados = parqueaderos?.filter(p => p.estado === 'ocupado').length || 0
  const libres = total - ocupados

  return (
    <div className="min-h-screen bg-slate-50/50">
      <Navbar user={perfil} />

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Sección de Estadísticas */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatsCard title="Total Puestos" value={total} icon={<Car className="h-5 w-5" />} color="text-blue-600" />
          <StatsCard title="Disponibles" value={libres} icon={<CheckCircle2 className="h-5 w-5" />} color="text-green-600" />
          <StatsCard title="Ocupados" value={ocupados} icon={<XCircle className="h-5 w-5" />} color="text-red-600" />
        </div>

        {/* Grilla de Parqueaderos (Componente de Cliente para Real-time) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold tracking-tight">Estado del Parqueadero</h2>
            <div className="flex gap-2">
              <Badge variant="outline" className="bg-white">🚗 Carros</Badge>
              <Badge variant="outline" className="bg-white">🏍️ Motos</Badge>
            </div>
          </div>

          <ParkingGrid initialData={parqueaderos || []} />
        </div>
      </main>
    </div>
  )
}

function StatsCard({ title, value, icon, color }: any) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <div className={`${color}`}>{icon}</div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  )
}