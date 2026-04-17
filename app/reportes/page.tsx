'use client'

import { useState, useTransition } from 'react'
import { getReporteData, type FiltrosReporte } from './actions'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ScrollArea } from "@/components/ui/scroll-area"
import { BarChart3, Car, TrendingUp, Search, Download, Clock, CheckCircle2, AlertCircle } from 'lucide-react'

type Registro = {
    id: string
    placa: string
    tipo_vehiculo: string
    visita_a: string
    fecha_entrada: string
    fecha_salida: string | null
    estado_registro: string
    valor_cobrado: number
    numero_recibo: number
    perfiles: { nombre: string } | null
}

type Resumen = {
    totalRegistros: number
    totalIngresos: number
    carros: number
    motos: number
}

// Fechas por defecto: mes actual
function hoy() { return new Date().toISOString().split('T')[0] }
function primerDiaMes() {
    const d = new Date(); d.setDate(1)
    return d.toISOString().split('T')[0]
}

function formatearFecha(iso: string) {
    return new Date(iso).toLocaleString('es-CO', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    })
}

function formatearPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

function calcularDuracion(entrada: string, salida: string | null) {
    const fin = salida ? new Date(salida) : new Date()
    const mins = Math.floor((fin.getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins} min`
    const h = Math.floor(mins / 60); const m = mins % 60
    return `${h}h ${m}m`
}

export default function ReportesPage() {
    const [isPending, startTransition] = useTransition()
    const [registros, setRegistros] = useState<Registro[]>([])
    const [resumen, setResumen] = useState<Resumen | null>(null)
    const [buscado, setBuscado] = useState(false)

    const [filtros, setFiltros] = useState<FiltrosReporte>({
        desde: primerDiaMes(),
        hasta: hoy(),
        tipo_vehiculo: 'todos',
        placa: '',
        estado: 'todos',
    })

    const handleBuscar = () => {
        startTransition(async () => {
            const result = await getReporteData(filtros)
            setRegistros(result.registros as Registro[])
            setResumen(result.resumen)
            setBuscado(true)
        })
    }

    const handleExportCSV = () => {
        if (!registros.length) return
        const headers = ['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida', 'Duración', 'Estado', 'Cobrado', 'Registrado por']
        const rows = registros.map(r => [
            `#${r.numero_recibo}`,
            r.placa.toUpperCase(),
            r.tipo_vehiculo,
            r.visita_a || '',
            formatearFecha(r.fecha_entrada),
            r.fecha_salida ? formatearFecha(r.fecha_salida) : 'En parqueadero',
            calcularDuracion(r.fecha_entrada, r.fecha_salida),
            r.estado_registro,
            r.valor_cobrado || 0,
            r.perfiles?.nombre || 'Desconocido'
        ])
        const csv = [headers, ...rows].map(row => row.join(',')).join('\n')
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `reporte_${filtros.desde}_${filtros.hasta}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">

            {/* Encabezado */}
            <div className="flex items-center gap-3">
                <div className="p-3 bg-slate-800 rounded-lg text-white">
                    <BarChart3 size={26} />
                </div>
                <div>
                    <h1 className="text-3xl font-black text-slate-800">Reportes</h1>
                    <p className="text-slate-500">Historial de registros con filtros y resumen de ingresos</p>
                </div>
            </div>

            {/* Filtros */}
            <Card>
                <CardContent className="pt-5">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 items-end">

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Desde</Label>
                            <Input type="date" value={filtros.desde}
                                onChange={e => setFiltros(f => ({ ...f, desde: e.target.value }))} />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Hasta</Label>
                            <Input type="date" value={filtros.hasta}
                                onChange={e => setFiltros(f => ({ ...f, hasta: e.target.value }))} />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Vehículo</Label>
                            <Select value={filtros.tipo_vehiculo} onValueChange={v => setFiltros(f => ({ ...f, tipo_vehiculo: v }))}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="todos">Todos</SelectItem>
                                    <SelectItem value="carro">Carro</SelectItem>
                                    <SelectItem value="moto">Moto</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Estado</Label>
                            <Select value={filtros.estado} onValueChange={v => setFiltros(f => ({ ...f, estado: v }))}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="todos">Todos</SelectItem>
                                    <SelectItem value="activo">En parqueadero</SelectItem>
                                    <SelectItem value="finalizado">Finalizados</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Placa</Label>
                            <Input placeholder="Ej: ABC123" value={filtros.placa}
                                onChange={e => setFiltros(f => ({ ...f, placa: e.target.value.toUpperCase() }))} />
                        </div>

                    </div>

                    <div className="flex gap-3 mt-5">
                        <Button onClick={handleBuscar} disabled={isPending} className="gap-2 flex-1 md:flex-none">
                            <Search size={16} />
                            {isPending ? 'Buscando...' : 'Buscar registros'}
                        </Button>
                        {registros.length > 0 && (
                            <Button variant="outline" onClick={handleExportCSV} className="gap-2">
                                <Download size={16} /> Exportar CSV
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Tarjetas de resumen */}
            {resumen && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <ResumenCard
                        icon={<BarChart3 size={20} />}
                        label="Total registros"
                        value={resumen.totalRegistros.toString()}
                        color="text-blue-600"
                    />
                    <ResumenCard
                        icon={<TrendingUp size={20} />}
                        label="Ingresos periodo"
                        value={formatearPesos(resumen.totalIngresos)}
                        color="text-green-600"
                    />
                    <ResumenCard
                        icon={<Car size={20} />}
                        label="Carros"
                        value={resumen.carros.toString()}
                        color="text-slate-600"
                    />
                    <ResumenCard
                        icon={<Car size={20} className="scale-75" />}
                        label="Motos"
                        value={resumen.motos.toString()}
                        color="text-slate-600"
                    />
                </div>
            )}

            {/* Tabla de resultados */}
            {buscado && (
                <Card>
                    <CardHeader className="pb-3 flex-row items-center justify-between">
                        <CardTitle className="text-base font-bold text-slate-700">
                            {registros.length === 0
                                ? 'Sin resultados para los filtros seleccionados'
                                : `${registros.length} registro${registros.length !== 1 ? 's' : ''} encontrado${registros.length !== 1 ? 's' : ''}`}
                        </CardTitle>
                    </CardHeader>

                    {registros.length > 0 && (
                        <CardContent className="p-0">
                            <ScrollArea className="h-[520px] w-full">
                                <Table>
                                    <TableHeader className="sticky top-0 bg-slate-50 z-10">
                                        <TableRow>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Recibo</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Placa</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Tipo</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Visita a</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Entrada</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Duración</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Estado</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500 text-right">Cobrado</TableHead>
                                            <TableHead className="font-bold text-xs uppercase text-slate-500">Vigilante</TableHead>
                                        </TableRow>
                                    </TableHeader>

                                    <TableBody>
                                        {registros.map((r) => (
                                            <TableRow key={r.id} className="hover:bg-slate-50/50">
                                                <TableCell>
                                                    <span className="font-mono font-bold text-blue-600">#{r.numero_recibo}</span>
                                                </TableCell>
                                                <TableCell>
                                                    <span className="font-black text-slate-800 tracking-wider">{r.placa.toUpperCase()}</span>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="capitalize text-xs">
                                                        {r.tipo_vehiculo}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-slate-600 text-sm">{r.visita_a || '—'}</TableCell>
                                                <TableCell className="text-slate-600 text-sm whitespace-nowrap">
                                                    {formatearFecha(r.fecha_entrada)}
                                                </TableCell>
                                                <TableCell>
                                                    <span className="flex items-center gap-1 text-sm text-slate-600">
                                                        <Clock size={13} className="text-slate-400" />
                                                        {calcularDuracion(r.fecha_entrada, r.fecha_salida)}
                                                    </span>
                                                </TableCell>
                                                <TableCell>
                                                    {r.estado_registro === 'activo' ? (
                                                        <Badge className="bg-green-100 text-green-700 border-green-200 gap-1">
                                                            <AlertCircle size={11} /> Adentro
                                                        </Badge>
                                                    ) : (
                                                        <Badge className="bg-slate-100 text-slate-600 border-slate-200 gap-1">
                                                            <CheckCircle2 size={11} /> Salió
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <span className={`font-bold ${(r.valor_cobrado || 0) > 0 ? 'text-green-700' : 'text-slate-400'}`}>
                                                        {(r.valor_cobrado || 0) > 0 ? formatearPesos(r.valor_cobrado) : 'Gratis'}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-slate-500 text-sm">
                                                    {r.perfiles?.nombre || '—'}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </ScrollArea>
                        </CardContent>
                    )}
                </Card>
            )}

            {/* Estado inicial */}
            {!buscado && (
                <div className="text-center py-16 text-slate-400">
                    <Search size={48} className="mx-auto mb-4 text-slate-200" strokeWidth={1} />
                    <p className="font-medium">Selecciona un rango de fechas y presiona Buscar</p>
                </div>
            )}
        </div>
    )
}

function ResumenCard({ icon, label, value, color }: {
    icon: React.ReactNode; label: string; value: string; color: string
}) {
    return (
        <Card className="shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</p>
                <div className={color}>{icon}</div>
            </CardHeader>
            <CardContent className="pb-4 px-4">
                <p className="text-2xl font-black text-slate-800 leading-tight">{value}</p>
            </CardContent>
        </Card>
    )
}