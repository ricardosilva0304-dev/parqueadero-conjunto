import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { guardarTarifas, crearVigilante } from './actions'

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Settings, ShieldCheck, UserPlus, Coins, Clock } from 'lucide-react'

export default async function ConfiguracionPage() {
    const supabase = await createClient()

    // 1. VERIFICACIÓN DE SEGURIDAD (Solo Admins)
    const { data: { user } } = await supabase.auth.getUser()
    const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', user?.id).single()

    if (perfil?.rol !== 'admin') {
        redirect('/') // Expulsar si es vigilante
    }

    // 2. Cargar Datos
    const { data: config } = await supabase.from('configuracion').select('*').single()
    const { data: vigilantes } = await supabase.from('perfiles').select('*').eq('rol', 'vigilante').order('created_at', { ascending: false })

    return (
        <div className="p-8 max-w-5xl mx-auto space-y-6">
            <div className="flex items-center gap-3 mb-8">
                <div className="p-3 bg-slate-800 rounded-lg text-white">
                    <Settings size={28} />
                </div>
                <div>
                    <h1 className="text-3xl font-black text-slate-800">Configuración del Sistema</h1>
                    <p className="text-slate-500">Ajusta tarifas de cobro y gestiona el personal de seguridad</p>
                </div>
            </div>

            <Tabs defaultValue="tarifas" className="w-full">
                <TabsList className="grid w-full grid-cols-2 h-14 bg-slate-200/50 mb-6">
                    <TabsTrigger value="tarifas" className="text-lg font-bold data-[state=active]:bg-blue-600 data-[state=active]:text-white"><Coins className="mr-2 h-5 w-5" /> Tarifas y Reglas</TabsTrigger>
                    <TabsTrigger value="vigilantes" className="text-lg font-bold data-[state=active]:bg-slate-800 data-[state=active]:text-white"><ShieldCheck className="mr-2 h-5 w-5" /> Personal (Vigilantes)</TabsTrigger>
                </TabsList>

                {/* PESTAÑA 1: TARIFAS */}
                <TabsContent value="tarifas">
                    <Card>
                        <CardHeader>
                            <CardTitle>Tarifas de Visitantes</CardTitle>
                            <CardDescription>Configura los precios que cobrará el sistema.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form action={guardarTarifas} className="space-y-6">

                                {/* Visualizador de la regla matemática */}
                                <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex gap-4 items-center">
                                    <Clock className="text-blue-600 w-10 h-10" />
                                    <div>
                                        <p className="font-bold text-blue-900 text-lg">Regla de Cobro Activa:</p>
                                        <p className="text-blue-800 font-medium">Las primeras <b>2 horas</b> son gratis. Se cobra 1 tarifa de la hora 2 a la 12, y luego se vuelve a sumar la tarifa cada <b>12 horas</b>.</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-lg font-bold">Tarifa Carro ($)</Label>
                                        <Input name="tarifa_carro" type="number" defaultValue={config?.tarifa_carro} required className="h-14 text-2xl font-black text-blue-600" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-lg font-bold">Tarifa Moto ($)</Label>
                                        <Input name="tarifa_moto" type="number" defaultValue={config?.tarifa_moto} required className="h-14 text-2xl font-black text-emerald-600" />
                                    </div>
                                </div>

                                <Button type="submit" className="w-full h-12 text-lg bg-blue-600 hover:bg-blue-700">Guardar Tarifas</Button>
                            </form>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* PESTAÑA 2: VIGILANTES */}
                <TabsContent value="vigilantes">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                        {/* Formulario de creación */}
                        <Card className="md:col-span-1 h-fit border-slate-300">
                            <CardHeader className="bg-slate-50 border-b rounded-t-xl">
                                <CardTitle className="flex items-center gap-2"><UserPlus size={20} /> Nuevo Vigilante</CardTitle>
                            </CardHeader>
                            <CardContent className="pt-6">
                                <form action={crearVigilante} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label>Cédula</Label>
                                        <Input name="cedula" required placeholder="Ej: 102030" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Nombre Completo</Label>
                                        <Input name="nombre" required placeholder="Ej: Juan Pérez" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Contraseña</Label>
                                        <Input name="password" type="password" required placeholder="Min 6 caracteres" />
                                    </div>
                                    <Button type="submit" className="w-full bg-slate-800 hover:bg-slate-900">Crear Vigilante</Button>
                                </form>
                            </CardContent>
                        </Card>

                        {/* Lista de vigilantes */}
                        <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle>Personal Activo</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Cédula</TableHead>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Fecha Creación</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {vigilantes?.map((v) => (
                                            <TableRow key={v.id}>
                                                <TableCell className="font-mono font-bold text-slate-600">{v.cedula}</TableCell>
                                                <TableCell className="font-bold">{v.nombre}</TableCell>
                                                <TableCell className="text-slate-500">{new Date(v.created_at).toLocaleDateString()}</TableCell>
                                            </TableRow>
                                        ))}
                                        {(!vigilantes || vigilantes.length === 0) && (
                                            <TableRow>
                                                <TableCell colSpan={3} className="text-center text-slate-400 py-6">No hay vigilantes registrados</TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                    </div>
                </TabsContent>
            </Tabs>
        </div>
    )
}