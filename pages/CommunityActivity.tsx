
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
// Import Link from react-router-dom to fix missing name error
import { Link } from 'react-router-dom';

const CommunityActivity: React.FC<{ user: any }> = ({ user }) => {
  const [pendingValidations, setPendingValidations] = useState<any[]>([]);
  const [myLoans, setMyLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [vouchingId, setVouchingId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      // 1. Obtener validaciones pendientes donde YO soy el referente
      const { data: references, error: refError } = await supabase
        .from('community_references')
        .select(`
          id,
          applicant:applicant_id (
            id, 
            full_name, 
            dui,
            workplace, 
            reliability_score
          )
        `)
        .eq('referrer_id', user.id)
        .eq('is_trustworthy', false)
        .is('comments', null);

      if (refError) throw refError;

      // 2. Obtener mis propios préstamos
      const { data: mine, error: mineError } = await supabase
        .from('loans')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (mineError) throw mineError;

      setPendingValidations(references || []);
      setMyLoans(mine || []);
    } catch (err) {
      console.error("Error cargando datos de comunidad:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const channel = supabase
      .channel('community_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'community_references',
          filter: `referrer_id=eq.${user.id}`
        },
        () => {
          fetchData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.id]);

  const handleVouch = async (referenceId: string) => {
    setVouchingId(referenceId);
    try {
      const { error } = await supabase
        .from('community_references')
        .update({ 
          is_trustworthy: true, 
          comments: 'Validado positivamente por el referente vía DUI.' 
        })
        .eq('id', referenceId);
      
      if (error) throw error;
      setPendingValidations(prev => prev.filter(v => v.id !== referenceId));
    } catch (err) {
      console.error(err);
    } finally {
      setVouchingId(null);
    }
  };

  const handleReject = async (referenceId: string) => {
    setVouchingId(referenceId);
    try {
      const { error } = await supabase
        .from('community_references')
        .update({ 
          is_trustworthy: false, 
          comments: 'RECHAZADO: El referente indica que este usuario NO es confiable.' 
        })
        .eq('id', referenceId);
      
      if (error) throw error;
      setPendingValidations(prev => prev.filter(v => v.id !== referenceId));
    } catch (err) {
      console.error(err);
    } finally {
      setVouchingId(null);
    }
  };

  const getStatusStep = (status: string) => {
    switch(status) {
      case 'PENDING': return 2;
      case 'APPROVED': return 4;
      case 'PAID': return 4;
      case 'DEFAULTED': return 4;
      default: return 1;
    }
  };

  const maskDui = (dui: string) => {
    if (!dui) return '***';
    return dui.replace(/^(\d{4}).*/, '$1-****');
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center p-32 space-y-4">
      <div className="w-12 h-12 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
      <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">Sincronizando Muro de Confianza...</p>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        
        {/* SECCION 1: SOLICITUDES DE VALIDACION DONDE SOY REFERENCIA */}
        <div className="lg:col-span-2 space-y-8">
          <div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-2">Muro de Confianza</h2>
            <p className="text-slate-500 font-medium italic">Aquí aparecerán personas que citaron tu DUI para pedir tu respaldo.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pendingValidations.length > 0 ? (
              pendingValidations.map((validation) => (
                <div key={validation.id} className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-xl shadow-slate-200/40 hover:scale-[1.01] transition-transform">
                  <div className="flex items-center space-x-4 mb-6">
                    <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center font-black text-white shadow-lg shadow-blue-100">
                      {validation.applicant?.full_name[0]}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 leading-tight">{validation.applicant?.full_name}</h4>
                      <p className="text-[10px] text-blue-600 font-black uppercase tracking-widest">DUI: {maskDui(validation.applicant?.dui)}</p>
                    </div>
                  </div>
                  
                  <div className="bg-slate-50 p-4 rounded-2xl mb-6">
                    <div className="flex justify-between text-xs font-bold mb-2">
                      <span className="text-slate-400 uppercase tracking-tighter">Score de Integridad</span>
                      <span className="text-slate-900">{validation.applicant?.reliability_score}/100</span>
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-blue-600 h-full transition-all duration-1000" style={{ width: `${validation.applicant?.reliability_score}%` }}></div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-3 italic text-center">
                      Solicitante: <span className="text-slate-600 font-bold not-italic">{validation.applicant?.full_name || 'Usuario'}</span>
                    </p>
                  </div>

                  <div className="flex flex-col space-y-2">
                    <button 
                      disabled={vouchingId === validation.id}
                      onClick={() => handleVouch(validation.id)}
                      className="w-full py-4 bg-blue-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 transition shadow-lg shadow-blue-100 disabled:opacity-50"
                    >
                      {vouchingId === validation.id ? 'Sincronizando...' : 'Dar mi Aval (Es Confiable)'}
                    </button>
                    <button 
                      disabled={vouchingId === validation.id}
                      onClick={() => handleReject(validation.id)}
                      className="w-full py-3 bg-white text-red-600 border border-red-100 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-red-50 transition disabled:opacity-50"
                    >
                      No es Confiable
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 py-20 text-center bg-white rounded-[3rem] border-2 border-dashed border-slate-100">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                </div>
                <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Sin acciones pendientes</p>
                <p className="text-slate-300 text-xs mt-1 px-8">Nadie te ha pedido un aval recientemente. <br/> Tus propias solicitudes aparecen a la derecha.</p>
              </div>
            )}
          </div>
        </div>

        {/* SECCION 2: SEGUIMIENTO DE MIS PROCESOS */}
        <div className="space-y-8">
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tighter mb-2">Mis Procesos</h2>
            <p className="text-slate-400 text-sm font-medium">Estado de los préstamos que TÚ has pedido.</p>
          </div>

          <div className="space-y-6">
            {myLoans.length > 0 ? (
              myLoans.map((loan) => (
                <div key={loan.id} className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm hover:shadow-md transition">
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-[10px] font-black bg-slate-100 px-3 py-1 rounded-full text-slate-500 uppercase tracking-widest">
                      REF: {loan.id.slice(0,6).toUpperCase()}
                    </span>
                    <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest ${
                      loan.status === 'APPROVED' || loan.status === 'PAID' ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-600'
                    }`}>
                      {loan.status}
                    </span>
                  </div>

                  <div className="space-y-6 relative">
                    <div className="absolute left-[11px] top-2 bottom-2 w-0.5 bg-slate-100"></div>
                    
                    {[
                      { step: 1, label: 'Identidad Registrada', desc: 'DUI validado por sistema' },
                      { step: 2, label: 'Análisis Facial IA', desc: `Honestidad: ${loan.analysis_score || '--'}%` },
                      { step: 3, label: 'Aval Comunitario', desc: 'Esperando respuesta de tus referentes' },
                      { step: 4, label: 'Desembolso Final', desc: loan.status === 'APPROVED' ? 'Monto en cuenta' : 'En proceso' }
                    ].map((item) => {
                      const isActive = getStatusStep(loan.status) >= item.step;
                      return (
                        <div key={item.step} className="flex items-start space-x-4 relative z-10">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-500 ${
                            isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-100 scale-110' : 'bg-slate-200 text-slate-400'
                          }`}>
                            {isActive ? (
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg>
                            ) : (
                              <span className="text-[10px] font-black">{item.step}</span>
                            )}
                          </div>
                          <div>
                            <h5 className={`text-xs font-black uppercase tracking-tight ${isActive ? 'text-slate-900' : 'text-slate-400'}`}>{item.label}</h5>
                            <p className="text-[10px] text-slate-400 font-medium leading-tight">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center bg-slate-50 rounded-[2rem] border border-slate-100">
                <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">No has pedido préstamos</p>
                <Link to="/apply" className="text-blue-600 text-[10px] font-black uppercase mt-2 inline-block">Solicitar $25 ahora</Link>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default CommunityActivity;
