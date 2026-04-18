import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { guardarTarifas, crearVigilante } from './actions'
import { Sidebar } from '@/components/sidebar'
import { Clock, ShieldCheck, UserPlus, Car } from 'lucide-react'

const inputClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`
const labelClass = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

export default async function ConfiguracionPage() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', user?.id).single()
    if (perfil?.rol !== 'admin') redirect('/')

    const { data: config } = await supabase.from('configuracion').select('*').single()
    const { data: vigilantes } = await supabase.from('perfiles').select('*').eq('rol', 'vigilante').order('created_at', { ascending: false })

    return (
        <div className="app-layout">
            <Sidebar />
            <div className="main-content">
                <div className="topbar" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-6 fade-in">

                    <div>
                        <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Configuración</h1>
                        <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Tarifas y gestión de vigilantes</p>
                    </div>

                    {/* Tarifas y crear vigilante — stack en móvil, grid en desktop */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

                        {/* TARIFAS */}
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <Car size={16} className="text-gray-500" />
                                <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Tarifas de visitantes</h2>
                            </div>

                            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100 mb-4">
                                <Clock size={15} className="text-gray-400 mt-0.5 shrink-0" />
                                <p className="text-xs text-gray-500 leading-relaxed">
                                    Las primeras <strong>2 horas son gratuitas</strong>. Luego se cobra 1 tarifa por cada <strong>12 horas</strong> o fracción.
                                </p>
                            </div>

                            <form action={guardarTarifas} className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelClass}>Tarifa carro ($)</label>
                                        <input name="tarifa_carro" type="number" defaultValue={config?.tarifa_carro}
                                            required min="0" className={`${inputClass} text-base font-bold`} />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Tarifa moto ($)</label>
                                        <input name="tarifa_moto" type="number" defaultValue={config?.tarifa_moto}
                                            required min="0" className={`${inputClass} text-base font-bold`} />
                                    </div>
                                </div>
                                <button type="submit"
                                    className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold
                             hover:bg-gray-800 active:scale-[0.98] transition-all">
                                    Guardar tarifas
                                </button>
                            </form>
                        </div>

                        {/* CREAR VIGILANTE */}
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <UserPlus size={16} className="text-gray-500" />
                                <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Crear vigilante</h2>
                            </div>

                            <form action={crearVigilante} className="space-y-3">
                                <div>
                                    <label className={labelClass}>Cédula</label>
                                    <input name="cedula" placeholder="Número de cédula" required className={inputClass} />
                                </div>
                                <div>
                                    <label className={labelClass}>Nombre completo</label>
                                    <input name="nombre" placeholder="Nombre del vigilante" required className={inputClass} />
                                </div>
                                <div>
                                    <label className={labelClass}>Contraseña</label>
                                    <input name="password" type="password" placeholder="Mínimo 8 caracteres" required className={inputClass} />
                                </div>
                                <button type="submit"
                                    className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold
                             hover:bg-gray-800 active:scale-[0.98] transition-all">
                                    Crear vigilante
                                </button>
                            </form>
                        </div>

                    </div>

                    {/* LISTA VIGILANTES */}
                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                        <div className="flex items-center gap-2 px-4 sm:px-6 py-4 border-b border-gray-100">
                            <ShieldCheck size={16} className="text-gray-500" />
                            <h2 className="font-semibold text-gray-900 text-sm sm:text-base">Personal activo</h2>
                            <span className="ml-auto text-xs text-gray-400">{vigilantes?.length || 0} vigilante{vigilantes?.length !== 1 ? 's' : ''}</span>
                        </div>

                        {(!vigilantes || vigilantes.length === 0) ? (
                            <p className="text-sm text-gray-400 text-center py-10">Sin vigilantes registrados</p>
                        ) : (
                            <div className="divide-y divide-gray-50">
                                {vigilantes.map((v: any) => (
                                    <div key={v.id} className="flex items-center gap-3 px-4 sm:px-6 py-3.5">
                                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                                            <span className="text-xs font-bold text-gray-500">{v.nombre?.charAt(0)?.toUpperCase()}</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-gray-900 truncate">{v.nombre}</p>
                                            <p className="text-xs text-gray-400 font-mono">{v.cedula}</p>
                                        </div>
                                        <p className="text-xs text-gray-300 hidden sm:block shrink-0">
                                            {new Date(v.created_at).toLocaleDateString('es-CO')}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                </main>
            </div>
        </div>
    )
}