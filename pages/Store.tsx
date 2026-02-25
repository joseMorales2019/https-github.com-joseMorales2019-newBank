import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';

const Store: React.FC<{ user: any }> = ({ user }) => {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<any>(user);
  const [notification, setNotification] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [diamondFrame, setDiamondFrame] = useState(0);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (data) setProfile(data);
    };
    fetchProfile();

    // Suscripción en tiempo real para cambios en el perfil del usuario (Diamantes, Verificación, etc.)
    const profileChannel = supabase
      .channel(`profile_realtime_store_${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        (payload) => {
          // Cambio detectado en perfil (Realtime)
          setProfile(payload.new);
        }
      )
      .subscribe();

    // Listener para recibir la notificación de Wompi vía postMessage (Feedback visual inmediato)
    const handleWompiMessage = async (event: MessageEvent) => {
      if (event.origin !== "https://pagos.wompi.sv") return;

      const data = event.data;
      
      if (data && data.IdIntentoPago === "0c791599-d163-4cde-b410-1865c1d7e04b") {
        if (data.ResultadoTransaccion === "ExitosaAprobada") {
          setNotification({ msg: `¡Transacción Exitosa! Los diamantes se acreditarán en segundos. ID: ${data.IdTransaccion}`, type: 'success' });
          setTimeout(() => setNotification(null), 6000);
        } else if (data.ResultadoTransaccion === "Rechazada" || data.ResultadoTransaccion === "Denegada" || data.ResultadoTransaccion === "Error") {
          const customMsg = data.Mensaje?.toLowerCase().includes("tarjeta") || data.Mensaje?.toLowerCase().includes("invalid")
            ? "Transacción Denegada: El número de la tarjeta es inválido."
            : "La transacción ha sido denegada o ha ocurrido un error.";
            
          setNotification({ msg: customMsg, type: 'error' });
          setTimeout(() => setNotification(null), 5000);
        }
      }
    };

    window.addEventListener('message', handleWompiMessage);

    // Carga dinámica del script de Wompi
    const script = document.createElement('script');
    script.src = "https://pagos.wompi.sv/js/wompi.pagos.js";
    script.async = true;
    document.body.appendChild(script);

    return () => {
      window.removeEventListener('message', handleWompiMessage);
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
      supabase.removeChannel(profileChannel);
    };
  }, [user.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      setDiamondFrame(prev => (prev >= 61 ? 0 : prev + 1));
    }, 40);
    return () => clearInterval(timer);
  }, []);

  const handleManualReport = async (item: string, amount: number) => {
    const voucher = prompt(`Introduce el ID de transacción de Wompi para tu compra de ${item}:`);
    if (!voucher) return;

    setLoading(true);
    try {
      let updates: any = {};
      if (item === 'DIAMOND') updates.store_diamonds = (profile.store_diamonds || 0) + 100;
      if (item === 'VERIFICATION') {
        updates.is_verified = true;
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        updates.verified_until = nextYear.toISOString();
      }
      if (item === 'PROJECT_VERIFICATION') {
        updates.project_trust_insignia_count = (profile.project_trust_insignia_count || 0) + 1;
      }
      if (item === 'INVESTOR_VERIFICATION') {
        updates.is_verified = true;
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        updates.verified_until = nextYear.toISOString();
      }
      if (item === 'PREFERENTIAL_LOCATION') {
        updates.pref_location_count = (profile.pref_location_count || 0) + 1;
      }
      if (item === 'VISION') updates.project_vision_units = (profile.project_vision_units || 0) + 1;
      if (item === 'FEEDBACK') {
        updates.feedback_count = (profile.feedback_count || 0) + 1;
      }

      const { error } = await supabase.from('profiles').update(updates).eq('id', user.id);
      if (error) throw error;
      
      alert(`¡Compra de ${item} exitosa!`);
    } catch (err) {
      console.error(err);
      alert("Error al procesar la compra.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      {notification && (
        <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md p-4 rounded-2xl shadow-2xl border animate-bounce-short ${notification.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
          <div className="flex items-center gap-3">
            <span className="text-2xl">{notification.type === 'success' ? '✅' : '❌'}</span>
            <p className="text-xs font-black uppercase tracking-tight">{notification.msg}</p>
          </div>
        </div>
      )}

      <div className="text-center mb-12">
        <h2 className="text-5xl font-black uppercase tracking-tighter text-slate-900 mb-4 italic">Tienda NewBank</h2>
        <div className="flex flex-wrap justify-center gap-4 bg-white p-4 rounded-3xl shadow-xl inline-flex border border-slate-100">
          <div className="flex items-center gap-2 px-4">
            <span className="text-2xl animate-bounce">💎</span>
            <span className="font-black text-slate-700">{profile.store_diamonds || 0}</span>
          </div>
          <div className="flex items-center gap-2 border-l border-r px-4">
            <span className="text-2xl animate-pulse">🛡️</span>
            <span className="font-black text-slate-700">{profile.project_trust_insignia_count || 0}</span>
          </div>
          <div className="flex items-center gap-2 border-r px-4">
            <span className="text-2xl animate-bounce">📍</span>
            <span className="font-black text-slate-700">{profile.pref_location_count || 0}</span>
          </div>
          <div className="flex items-center gap-2 border-r px-4">
            <span className="text-2xl animate-pulse">💬</span>
            <span className="font-black text-slate-700">{profile.feedback_count || 0}</span>
          </div>
          <div className="flex items-center gap-2 px-4">
            <span className="text-2xl animate-spin-slow">🔍</span>
            <span className="font-black text-slate-700">{profile.project_vision_units || 0}</span>
          </div>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-100 p-6 sm:p-8 rounded-[2.5rem] mb-16 flex flex-col md:flex-row justify-around items-center gap-8 animate-fade-in shadow-inner">
        <div className="text-center md:text-left">
          <div className="text-xl font-black text-blue-600 uppercase italic">Escala de Crédito Comunitario</div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Tu capacidad de préstamo crece con tus diamantes</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 w-full md:w-auto">
          <div className="text-center bg-white p-4 rounded-2xl shadow-sm border border-blue-100">
            <span className="text-2xl font-black text-slate-900 block mb-1">100 💎</span>
            <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-0.5">Préstamo de $25</span>
            <span className="text-[8px] font-bold text-slate-400 uppercase">Tasa de Interés: 20%</span>
          </div>
          <div className="text-center bg-white p-4 rounded-2xl shadow-sm border border-blue-100">
            <span className="text-2xl font-black text-slate-900 block mb-1">200 💎</span>
            <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-0.5">Préstamo de $50</span>
            <span className="text-[8px] font-bold text-slate-400 uppercase">Tasa de Interés: 20%</span>
          </div>
          <div className="text-center bg-white p-4 rounded-2xl shadow-sm border border-blue-100">
            <span className="text-2xl font-black text-slate-900 block mb-1">300 💎</span>
            <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-0.5">Préstamo de $75</span>
            <span className="text-[8px] font-bold text-slate-400 uppercase">Tasa de Interés: 20%</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
        {/* DIAMANTE */}
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border-4 border-white hover:border-blue-400 transition-all group flex flex-col items-center text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-blue-600 blur-[50px] opacity-40 group-hover:opacity-80 transition-opacity animate-pulse"></div>
            <div className="absolute inset-0 bg-cyan-400 blur-[20px] opacity-20 animate-pulse delay-75"></div>
            <img 
              src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
              alt="Diamond Animated" 
              className="w-32 h-32 object-contain relative z-10 drop-shadow-[0_0_20px_rgba(59,130,246,1)]"
            />
          </div>
          <h3 className="text-2xl font-black uppercase text-slate-900 mb-2">Diamante de Crédito</h3>
          <p className="text-xs font-bold text-slate-500 mb-6 leading-relaxed">
            Obtén <span className="text-blue-600 font-black">100 diamantes</span> de microcrédito por 25 dólares. 
            Habilita la opción de realizar un <span className="text-slate-900 font-black">préstamo de 25 dólares</span> con una tasa de interés del 20%.
          </p>
          <div className="text-4xl font-black text-blue-600 mb-8">$25.00</div>
          <div className="w-full flex justify-center">
            <div className="wompi_button_widget" data-url-pago="https://pagos.wompi.sv/IntentoPago/Redirect?id=0c791599-d163-4cde-b410-1865c1d7e04b&esWidget=1" data-render="widget"></div>
          </div>
        </div>

        {/* INSIGNIA DE PROYECTO */}
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border-4 border-white hover:border-green-400 transition-all group flex flex-col items-center text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-green-400 blur-3xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
            <img src="https://cdn-icons-png.flaticon.com/512/7641/7641727.png" alt="Verified" className="w-32 h-32 object-contain animate-pulse relative z-10" style={{ animationDuration: '1.5s' }} />
          </div>
          <h3 className="text-2xl font-black uppercase text-slate-900 mb-2">Insignia de Confianza en proyecto</h3>
          <p className="text-xs font-bold text-slate-500 mb-6 leading-relaxed">Adquiere unidades de validación para destacar tus proyectos con sello de confianza.</p>
          <div className="text-4xl font-black text-green-600 mb-4">$25.00</div>
          <button onClick={() => handleManualReport('PROJECT_VERIFICATION', 25)} className="w-full py-4 bg-green-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-105 transition">Comprar Unidad</button>
        </div>

        {/* UBICACION PREFERENCIAL */}
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border-4 border-white hover:border-purple-400 transition-all group flex flex-col items-center text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-purple-400 blur-3xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
            <img src="https://cdn-icons-png.flaticon.com/512/1865/1865269.png" alt="Location" className="w-32 h-32 object-contain animate-bounce relative z-10" style={{ animationDuration: '3s' }} />
          </div>
          <h3 className="text-2xl font-black uppercase text-slate-900 mb-2">ubicacion preferencial</h3>
          <p className="text-xs font-bold text-slate-500 mb-6 leading-relaxed">Obtén el derecho a posicionar un proyecto en los primeros lugares de la galería.</p>
          <div className="text-4xl font-black text-purple-600 mb-4">$50.00</div>
          <button onClick={() => handleManualReport('PREFERENTIAL_LOCATION', 50)} className="w-full py-4 bg-purple-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-105 transition">Adquirir Unidad</button>
        </div>

        {/* FEEDBACK IA */}
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border-4 border-white hover:border-yellow-400 transition-all group flex flex-col items-center text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-yellow-400 blur-3xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
            <img src="https://cdn-icons-png.flaticon.com/512/3067/3067451.png" alt="Feedback" className="w-32 h-32 object-contain animate-bounce relative z-10" />
          </div>
          <h3 className="text-2xl font-black uppercase text-slate-900 mb-2">Comprar Feedback</h3>
          <p className="text-xs font-bold text-slate-500 mb-6 leading-relaxed">Adquiere análisis detallados de IA para mejorar la viabilidad de tus proyectos.</p>
          <div className="text-4xl font-black text-yellow-600 mb-8">$10.00</div>
          <button onClick={() => handleManualReport('FEEDBACK', 10)} className="w-full py-4 bg-yellow-500 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-105 transition">Adquirir Feedback</button>
        </div>

        {/* PODER DE VISION */}
        <div className="bg-white p-8 rounded-[3rem] shadow-2xl border-4 border-white hover:border-indigo-400 transition-all group flex flex-col items-center text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-indigo-400 blur-3xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
            <img src="https://cdn-icons-png.flaticon.com/512/1000/1000946.png" alt="Vision" className="w-32 h-32 object-contain relative z-10 animate-spin-slow" />
          </div>
          <h3 className="text-2xl font-black uppercase text-slate-900 mb-2">Poder de Visión</h3>
          <p className="text-xs font-bold text-slate-500 mb-6 leading-relaxed">Desbloquea detalles de proyectos privados.</p>
          <div className="text-4xl font-black text-indigo-600 mb-8">$5.00</div>
          <button onClick={() => handleManualReport('VISION', 5)} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-105 transition">Desbloquear Visión</button>
        </div>
      </div>

      <style>{`
        @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .animate-spin-slow { animation: spin-slow 10s linear infinite; }
        .animate-fade-in { animation: fadeIn 0.8s ease-out forwards; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes bounce-short { 0%, 100% { transform: translate(-50%, 0); } 50% { transform: translate(-50%, -10px); } }
        .animate-bounce-short { animation: bounce-short 1s ease-in-out infinite; }
      `}</style>
    </div>
  );
};

export default Store;