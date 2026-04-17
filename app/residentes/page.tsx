'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { guardarApartamento } from './actions'

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Building, Users, Phone, Trash2, PlusCircle, UserCheck } from 'lucide-react'

// Constantes de tu conjunto residencial
const TORRES = ['5', '6', '7', '8']
const PISOS = ['6', '5', '4', '3', '2', '1'] // De arriba hacia abajo visualmente
const APTOS_POR_PISO = ['01', '02', '03', '04']

export default function ResidentesPage() {
    const [apartamentosBD, setApartamentosBD] = useState<any[]>([])
    const [modalAbierto, setModalAbierto] = useState(false)

    // Estados para el formulario
    const [torreSelec, setTorreSelec] = useState('')
    const [aptoSelec, setAptoSelec] = useState('')
    const [titular, setTitular] = useState({ nombre: '', telefono: '', tipo: 'residente' })
    const [miembros, setMiembros] = useState<{ nombre: string, telefono: string }[]>([])

    const supabase = createClient()

    // Cargar datos en tiempo real
    useEffect(() => {
        const fetchAptos = async () => {
            const { data } = await supabase.from('apartamentos').select('*')
            if (data) setApartamentosBD(data)
        }
        fetchAptos()

        const channel = supabase.channel('aptos_cambios')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'apartamentos' }, fetchAptos)
            .subscribe()

        return () => { supabase.removeChannel(channel) }
    }, [supabase])

    // Abrir modal y cargar datos si ya existe alguien registrado
    const abrirApto = (torre: string, numero: string) => {
        const data = apartamentosBD.find(a => a.torre === torre && a.numero === numero)
        setTorreSelec(torre)
        setAptoSelec(numero)

        if (data) {
            setTitular({ nombre: data.titular_nombre, telefono: data.titular_telefono || '', tipo: data.titular_tipo })
            setMiembros(data.miembros || [])
        } else {
            setTitular({ nombre: '', telefono: '', tipo: 'residente' })
            setMiembros([])
        }
        setModalAbierto(true)
    }

    const handleGuardar = async (e: React.FormEvent) => {
        e.preventDefault()
        try {
            await guardarApartamento({
                torre: torreSelec,
                numero: aptoSelec,
                titular_nombre: titular.nombre,
                titular_telefono: titular.telefono,
                titular_tipo: titular.tipo,
                miembros: miembros
            })
            setModalAbierto(false)
        } catch (error) {
            alert('Error al guardar la información')
        }
    }

    // Lógica dinámica para familiares
    const addFamiliar = () => setMiembros([...miembros, { nombre: '', telefono: '' }])
    const removeFamiliar = (index: number) => setMiembros(miembros.filter((_, i) => i !== index))
    const updateFamiliar = (index: number, campo: 'nombre' | 'telefono', valor: string) => {
        const nuevos = [...miembros]
        nuevos[index][campo] = valor
        setMiembros(nuevos)
    }

    return (
        <div className="p-8 max-w-7xl mx-auto space-y-6">
            <div className="flex items-center gap-3 mb-8">
                <div className="p-3 bg-blue-600 rounded-lg text-white">
                    <Building size={28} />
                </div>
                <div>
                    <h1 className="text-3xl font-black text-slate-800">Directorio de Residentes</h1>
                    <p className="text-slate-500">Gestiona la información de apartamentos y sus ocupantes</p>
                </div>
            </div>

            {/* MAPA DE APARTAMENTOS POR TORRES */}
            <Tabs defaultValue="5" className="w-full">
                <TabsList className="grid w-full grid-cols-4 h-14 bg-slate-200/50 mb-8">
                    {TORRES.map(t => (
                        <TabsTrigger key={t} value={t} className="text-lg font-bold data-[state=active]:bg-blue-600 data-[state=active]:text-white transition-all">
                            Torre {t}
                        </TabsTrigger>
                    ))}
                </TabsList>

                {TORRES.map(torre => (
                    <TabsContent key={torre} value={torre}>
                        <div className="space-y-4">
                            {PISOS.map(piso => (
                                <div key={piso} className="flex gap-4 items-center">
                                    <div className="w-16 text-center font-black text-slate-300 text-xl">P {piso}</div>
                                    <div className="grid grid-cols-4 gap-4 flex-1">
                                        {APTOS_POR_PISO.map(sufijo => {
                                            const numero = `${piso}${sufijo}`
                                            const aptoData = apartamentosBD.find(a => a.torre === torre && a.numero === numero)
                                            const estaOcupado = !!aptoData

                                            return (
                                                <Card
                                                    key={numero}
                                                    onClick={() => abrirApto(torre, numero)}
                                                    className={`cursor-pointer hover:scale-[1.02] transition-transform border-l-4 ${estaOcupado ? 'border-l-blue-500 bg-white shadow-md' : 'border-l-slate-300 bg-slate-50 shadow-sm'
                                                        }`}
                                                >
                                                    <CardContent className="p-4 flex flex-col justify-center min-h-[100px]">
                                                        <div className="flex justify-between items-start mb-2">
                                                            <span className="font-black text-xl text-slate-700">{numero}</span>
                                                            {estaOcupado && <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{aptoData.titular_tipo}</Badge>}
                                                        </div>
                                                        {estaOcupado ? (
                                                            <div className="text-sm">
                                                                <p className="font-bold text-slate-800 truncate">{aptoData.titular_nombre}</p>
                                                                <p className="text-slate-500 flex items-center gap-1 mt-1 text-xs">
                                                                    <Users size={12} /> {aptoData.miembros?.length || 0} familiares
                                                                </p>
                                                            </div>
                                                        ) : (
                                                            <p className="text-sm text-slate-400 font-medium italic">Sin registro</p>
                                                        )}
                                                    </CardContent>
                                                </Card>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>

            {/* MODAL PARA REGISTRAR/EDITAR */}
            <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader className="border-b pb-4 mb-4">
                        <DialogTitle className="text-2xl font-black text-blue-700 flex items-center gap-2">
                            <Building /> Torre {torreSelec} - Apto {aptoSelec}
                        </DialogTitle>
                    </DialogHeader>

                    <form onSubmit={handleGuardar} className="space-y-6">
                        {/* SECCIÓN TITULAR */}
                        <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-4">
                            <h3 className="font-bold text-blue-800 flex items-center gap-2">
                                <UserCheck size={18} /> Datos del Titular Principal
                            </h3>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Nombre Completo</Label>
                                    <Input value={titular.nombre} onChange={e => setTitular({ ...titular, nombre: e.target.value })} required placeholder="Ej: Carlos Ramírez" />
                                </div>
                                <div className="space-y-2">
                                    <Label>Teléfono / Celular</Label>
                                    <Input value={titular.telefono} onChange={e => setTitular({ ...titular, telefono: e.target.value })} required placeholder="300..." />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>¿Es Propietario o Residente (Arrendatario)?</Label>
                                <Select value={titular.tipo} onValueChange={v => setTitular({ ...titular, tipo: v })}>
                                    <SelectTrigger className="bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="propietario">Propietario</SelectItem>
                                        <SelectItem value="residente">Residente (Arrendatario)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* SECCIÓN FAMILIARES (DINÁMICA) */}
                        <div className="space-y-4">
                            <div className="flex justify-between items-center border-b pb-2">
                                <h3 className="font-bold text-slate-700 flex items-center gap-2">
                                    <Users size={18} /> Miembros del Hogar
                                </h3>
                                <Button type="button" variant="outline" size="sm" onClick={addFamiliar} className="gap-2 border-dashed border-2">
                                    <PlusCircle size={16} /> Añadir Persona
                                </Button>
                            </div>

                            {miembros.length === 0 ? (
                                <p className="text-sm text-slate-400 italic text-center py-4 bg-slate-50 rounded-lg">No hay familiares adicionales registrados.</p>
                            ) : (
                                <div className="space-y-3">
                                    {miembros.map((m, index) => (
                                        <div key={index} className="flex gap-3 items-start bg-white p-3 rounded-lg border shadow-sm relative group">
                                            <div className="flex-1 space-y-1">
                                                <Label className="text-xs text-slate-500">Nombre</Label>
                                                <Input value={m.nombre} onChange={e => updateFamiliar(index, 'nombre', e.target.value)} required placeholder="Nombre del familiar" />
                                            </div>
                                            <div className="flex-1 space-y-1">
                                                <Label className="text-xs text-slate-500">Teléfono</Label>
                                                <Input value={m.telefono} onChange={e => updateFamiliar(index, 'telefono', e.target.value)} placeholder="Celular" />
                                            </div>
                                            <div className="pt-6">
                                                <Button type="button" variant="ghost" size="icon" onClick={() => removeFamiliar(index)} className="text-red-500 hover:bg-red-50 hover:text-red-700">
                                                    <Trash2 size={18} />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <Button type="submit" className="w-full h-14 text-lg bg-emerald-600 hover:bg-emerald-700 shadow-lg">
                            Guardar Información del Apto
                        </Button>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    )
}