'use client'

import { useState, useEffect, useRef } from 'react'
import { useReactToPrint } from 'react-to-print'
import { createClient } from '@/lib/supabase/client'
import { finalizarSalida } from './actions'

// Componentes de la Interfaz (Shadcn y Propios)
import { ScrollArea } from "@/components/ui/scroll-area"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import RegistroVisitanteModal from '@/components/registro-visitante-modal'
import { ReciboPrint } from '@/components/recibo-print'

// Iconos
import { Car, User, Clock, Printer, LogOut } from 'lucide-react'

// Constante de cobro (puedes ajustarla o traerla de la BD después)
const TARIFA_POR_HORA = 5000;

export default function VisitantesPage() {
  const [visitantes, setVisitantes] = useState<any[]>([])
  const [seleccionado, setSeleccionado] = useState<any>(null)
  const [config, setConfig] = useState<any>(null)
  const componentRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  // 1. Cargar datos y escuchar cambios en tiempo real
  useEffect(() => {
    // CARGAR CONFIGURACIÓN DE TARIFAS
    const fetchConfig = async () => {
      const { data } = await supabase.from('configuracion').select('*').single()
      if (data) setConfig(data)
    }
    fetchConfig()

    const fetchVisitantes = async () => {
      const { data } = await supabase
        .from('registros')
        .select('*, perfiles(nombre)')
        .eq('estado_registro', 'activo')
        .order('fecha_entrada', { ascending: false })
      if (data) setVisitantes(data)
    }

    fetchVisitantes()

    const channel = supabase
      .channel('visitantes_activos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, fetchVisitantes)
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [supabase])

  // 2. Función para calcular tiempo y dinero (Nueva Regla: 2h gratis, cobro cada 12h)
  const calcularCobro = (entrada: string, tipoVehiculo: string) => {
    const inicio = new Date(entrada).getTime()
    const ahora = new Date().getTime()

    const minutos = Math.floor((ahora - inicio) / (1000 * 60))
    const horas = minutos / 60 // Usamos decimales para la precisión (ej: 2.5 horas)

    let total = 0

    // Solo calculamos si la configuración ya cargó de la Base de Datos
    if (config) {
      if (horas > 2) { // Después de 2 horas se empieza a cobrar
        // Math.ceil redondea hacia arriba:
        // Hasta 12 horas = 1 bloque. De 12.1 a 24 horas = 2 bloques, etc.
        const bloques = Math.ceil(horas / 12)

        // Verificamos si es carro o moto para aplicar su tarifa
        const tarifa = tipoVehiculo.toLowerCase() === 'moto' ? config.tarifa_moto : config.tarifa_carro

        total = bloques * tarifa
      }
    }

    return {
      total: total,
      tiempo: minutos
    }
  }

  // 3. Configuración de impresión
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Recibo_${seleccionado?.placa || 'Parqueadero'}`,
  })

  // 4. Lógica de Finalizar Salida
  const handleFinalizar = async () => {
    if (!seleccionado) return

    // Confirmación extra de seguridad para evitar clics por error
    if (!window.confirm(`¿Seguro que deseas dar salida al vehículo ${seleccionado.placa}?`)) return;

    const { total } = calcularCobro(seleccionado.fecha_entrada)

    try {
      await finalizarSalida(seleccionado.id, total)

      // Lanzamos la ventana de impresión
      handlePrint()

      // Limpiamos la selección
      setSeleccionado(null)
    } catch (error) {
      alert("Hubo un error al procesar la salida. Intenta de nuevo.")
    }
  }

  return (
    <>
      {/* Estilos globales para la impresión térmica */}
      <style>{`
        @media screen {
          .print-only { display: none; }
        }
        @media print {
          body * { visibility: hidden; }
          .print-only, .print-only * { visibility: visible; }
          .print-only { 
            position: absolute; 
            left: 0; 
            top: 0; 
            width: 100%;
          }
        }
      `}</style>

      {/* Ajustamos el height asumiendo que tienes un navbar de 64px (h-16) */}
      <div className="flex h-[calc(100vh-64px)] bg-white overflow-hidden">

        {/* COLUMNA IZQUIERDA: LISTA DE VEHÍCULOS */}
        <div className="w-1/3 border-r flex flex-col bg-white h-full z-10 shadow-[2px_0_10px_rgba(0,0,0,0.05)]">
          <div className="p-4 border-b flex justify-between items-center bg-slate-50">
            <h2 className="font-bold text-lg text-slate-800">Vehículos Adentro</h2>
            <RegistroVisitanteModal />
          </div>

          <ScrollArea className="flex-1">
            {visitantes.length === 0 ? (
              <p className="text-center text-slate-400 mt-10 text-sm">No hay visitantes en este momento.</p>
            ) : (
              visitantes.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setSeleccionado(v)}
                  className={`p-4 border-b cursor-pointer transition-colors ${seleccionado?.id === v.id
                    ? 'bg-blue-50 border-l-4 border-l-blue-600'
                    : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-black text-xl text-slate-800">{v.placa.toUpperCase()}</p>
                      <p className="text-sm text-slate-500 font-medium">{v.tipo_vehiculo}</p>
                    </div>
                    <Badge variant="outline" className="bg-white shadow-sm font-mono font-bold text-slate-600">
                      #{v.numero_recibo}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </ScrollArea>
        </div>

        {/* COLUMNA DERECHA: DETALLES Y COBRO */}
        <div className="flex-1 bg-slate-50/50 p-8 overflow-y-auto relative">
          {seleccionado ? (
            <div className="max-w-2xl mx-auto space-y-6">

              {/* Cabecera del seleccionado */}
              <div className="flex justify-between items-end pb-4 border-b">
                <div>
                  <h1 className="text-5xl font-black text-slate-900">{seleccionado.placa.toUpperCase()}</h1>
                  <p className="text-slate-500 mt-2 font-medium">
                    Ingresado por: <span className="text-slate-700">{seleccionado.perfiles?.nombre || 'Guardia'}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-1">Recibo No.</p>
                  <p className="text-4xl font-mono font-black text-blue-600">#{seleccionado.numero_recibo}</p>
                </div>
              </div>

              {/* Tarjetas de Información */}
              <div className="grid grid-cols-2 gap-4">
                <InfoCard icon={<User size={20} />} label="Visita a" value={seleccionado.visita_a} />
                <InfoCard
                  icon={<Clock size={20} />}
                  label="Hora de Entrada"
                  value={new Date(seleccionado.fecha_entrada).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                />
              </div>

              {/* Tarjeta de Cobro Total */}
              <Card className="p-8 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xl border-none">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-blue-100 text-sm uppercase font-bold tracking-wider mb-2">Tiempo transcurrido</p>
                    <p className="text-4xl font-bold flex items-baseline gap-2">
                      {calcularCobro(seleccionado.fecha_entrada).tiempo} <span className="text-xl font-medium text-blue-200">min</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-blue-100 text-sm uppercase font-bold tracking-wider mb-2">Total a Pagar</p>
                    <p className="text-5xl font-black tracking-tight">
                      ${calcularCobro(seleccionado.fecha_entrada).total.toLocaleString()}
                    </p>
                  </div>
                </div>
              </Card>

              {/* Botones de Acción */}
              <div className="flex gap-4 pt-4">
                <Button
                  onClick={handleFinalizar}
                  className="flex-1 h-16 bg-red-600 hover:bg-red-700 text-xl font-bold gap-3 shadow-lg transition-transform active:scale-95"
                >
                  <LogOut size={26} /> Finalizar Salida y Cobrar
                </Button>

                <Button
                  variant="outline"
                  onClick={() => handlePrint()}
                  title="Reimprimir ticket de entrada/salida"
                  className="h-16 px-6 border-slate-300 hover:bg-slate-100 text-slate-700"
                >
                  <Printer size={26} />
                </Button>
              </div>

              {/* COMPONENTE DE IMPRESIÓN OCULTO */}
              {/* Este div no se ve en pantalla, pero react-to-print lo extrae y lo envía a la impresora térmica */}
              <div className="hidden">
                <div ref={componentRef}>
                  <ReciboPrint
                    data={seleccionado}
                    total={calcularCobro(seleccionado.fecha_entrada).total}
                  />
                </div>
              </div>

            </div>
          ) : (

            /* ESTADO VACÍO (Cuando no hay ningún carro seleccionado) */
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
              <div className="p-8 bg-white rounded-full shadow-sm mb-6">
                <Car size={80} strokeWidth={1} className="text-slate-200" />
              </div>
              <h3 className="text-2xl font-bold text-slate-500 mb-2">Ningún vehículo seleccionado</h3>
              <p className="text-slate-400 font-medium">Selecciona un vehículo de la lista izquierda para ver detalles y cobrar</p>
            </div>

          )}
        </div>
      </div>
    </>
  )
}

// Componente miniatura para las tarjetas de información ("Visita a", "Hora")
function InfoCard({ icon, label, value }: { icon: React.ReactNode, label: string, value: string }) {
  return (
    <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
      <div className="p-3 bg-slate-50 rounded-lg text-blue-600">{icon}</div>
      <div>
        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">{label}</p>
        <p className="font-bold text-slate-700 text-lg">{value}</p>
      </div>
    </div>
  )
}