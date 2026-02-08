
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { Link } from 'react-router-dom';

const CommunityActivity: React.FC<{ user: any }> = ({ user }) => {
  const [pendingValidations, setPendingValidations] = useState<any[]>([]);
  const [myLoans, setMyLoans] = useState<any[]>([]);
  const [rejectionFound, setRejectionFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [vouchingId, setVouchingId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      // 1. Obtener validaciones pendientes donde YO soy el referente (Notificaciones de Aval)
      // Se especifica explícitamente el uso de la relación 'profiles!community_references_applicant_id_fkey'
      // para evitar la ambigüedad entre applicant_id y referrer_id.
      const { data: references, error: refError } = await supabase
        .from('community_references')
        .select(`
          id,
          applicant:profiles!community_references_applicant_id_fkey (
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

      // 2. Obtener mis propios préstamos y estado
      const { data: mine, error: mineError } = await supabase
        .from('loans')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (mineError) throw mineError;

      // 3. Verificar si el usuario actual ha sido reportado como NO CONFIABLE
      const { data: rejections } = await supabase
        .from('community_references')
        .select('id')
        .eq('applicant_id', user.id)
        .eq('is_trustworthy', false)
        .not('comments', 'is', null)
        .limit(1);

      setRejectionFound((rejections?.length || 0) > 0);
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
    if (!confirm("¿Estás seguro de reportar a este usuario como NO confiable? Esta acción es irreversible.")) return;
    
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
      <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">Sincronizando Notificaciones...</p>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        
        {/* SECCION 1: NOTIFICACIONES DE AVALES PENDIENTES */}
        <div className="lg:col-span-2 space-y-8">
          <div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-2 uppercase">Centro de Notificaciones</h2>
            <div className="bg-blue-50 border border-blue-100 p-5 rounded-3xl mb-6 shadow-sm">
              <p className="text-[11px] sm:text-xs text-blue-800 font-bold leading-relaxed">
                <span className="text-lg mr-2">🔒</span> 
                Este proceso es <span className="underline decoration-blue-300 decoration-2">confidencial</span> y el usuario a calificar nunca sabrá quién lo reportó como no confiable en caso de serlo. Su evaluación protege a toda la comunidad.
              </p>
            </div>
            <p className="text-slate-500 font-medium italic">Solicitudes de usuarios que requieren que verifiques su identidad con tu DUI:</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pendingValidations.length > 0 ? (
              pendingValidations.map((validation) => (
                <div key={validation.id} className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-xl shadow-slate-200/40 hover:scale-[1.01] transition-all">
                  <div className="flex items-center space-x-4 mb-6">
                    <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center font-black text-white shadow-lg shadow-blue-100">
                      {validation.applicant?.full_name?.[0] || '?'}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 leading-tight">{validation.applicant?.full_name}</h4>
                      <p className="text-[10px] text-blue-600 font-black uppercase tracking-widest">DUI: {maskDui(validation.applicant?.dui)}</p>
                    </div>
                  </div>
                  
                  <div className="bg-slate-50 p-4 rounded-2xl mb-6">
                    <div className="flex justify-between text-xs font-bold mb-2">
                      <span className="text-slate-400 uppercase tracking-tighter">Score Actual</span>
                      <span className="text-slate-900">{validation.applicant?.reliability_score}/100</span>
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-blue-600 h-full transition-all duration-1000" style={{ width: `${validation.applicant?.reliability_score}%` }}></div>
                    </div>
                  </div>

                  <div className="flex flex-col space-y-2">
                    <button 
                      disabled={vouchingId === validation.id}
                      onClick={() => handleVouch(validation.id)}
                      className="w-full py-4 bg-blue-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 transition shadow-lg shadow-blue-100 disabled:opacity-50"
                    >
                      {vouchingId === validation.id ? 'Sincronizando...' : 'Aprobar (Confiable)'}
                    </button>
                    <button 
                      disabled={vouchingId === validation.id}
                      onClick={() => handleReject(validation.id)}
                      className="w-full py-3 bg-white text-red-600 border border-red-100 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-red-50 transition disabled:opacity-50"
                    >
                      Reportar como No Confiable
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 py-20 text-center bg-white rounded-[3rem] border-2 border-dashed border-slate-100">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>
                <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Sin notificaciones de aval</p>
                <p className="text-slate-300 text-xs mt-1 px-8">No tienes solicitudes pendientes de validación por ahora.</p>
              </div>
            )}
          </div>
        </div>

        {/* SECCION 2: SEGUIMIENTO DE MIS PROCESOS Y NOTIFICACION DE ESTADO */}
        <div className="space-y-8">
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tighter mb-2">Estado de Mi Cuenta</h2>
            <p className="text-slate-400 text-sm font-medium">Información sobre tu habilitación de crédito.</p>
          </div>

          {rejectionFound && (
            <div className="bg-red-600 text-white p-6 rounded-[2.5rem] shadow-2xl shadow-red-200 border-4 border-red-500 animate-pulse ring-8 ring-red-500/10">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🚨</span>
                <h3 className="font-black text-sm uppercase tracking-widest">Aviso Importante</h3>
              </div>
              <p className="text-[11px] font-black leading-relaxed uppercase tracking-tight">
                Su cuenta no está habilitada para realizar un préstamo por no haber tenido un resultado favorable en la verificación. 
              </p>
              <div className="mt-4 pt-4 border-t border-red-400 text-[9px] font-bold opacity-80">
                Esta decisión se basa en reportes comunitarios anónimos recibidos durante su proceso de validación.
              </div>
            </div>
          )}

          <div className="space-y-6">
            {!rejectionFound && (
              <div className="bg-blue-600 text-white p-6 rounded-[2rem] shadow-xl shadow-blue-100">
                <h4 className="font-black text-[10px] uppercase tracking-widest mb-2 opacity-80">Score de Confiabilidad</h4>
                <div className="text-4xl font-black">{user.reliability_score}%</div>
                <p className="text-[10px] mt-2 font-medium">Recuerda que necesitas 5 avales positivos para habilitar tu primer préstamo.</p>
              </div>
            )}

            {myLoans.length > 0 ? (
              myLoans.map((loan) => (
                <div key={loan.id} className="bg-white rounded-[2.5rem] p-6 border border-slate-100 shadow-sm hover:shadow-md transition">
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-[10px] font-black bg-slate-100 px-3 py-1 rounded-full text-slate-500 uppercase tracking-widest">
                      SOLICITUD: {loan.id.slice(0,6).toUpperCase()}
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
                      { step: 1, label: 'Registro de Identidad', desc: 'DUI verificado exitosamente' },
                      { step: 2, label: 'Entrevista de IA', desc: `Nivel de Honestidad: ${loan.analysis_score || '--'}%` },
                      { step: 3, label: 'Validación Comunitaria', desc: rejectionFound ? 'Resultado no favorable' : 'En espera de avales' },
                      { step: 4, label: 'Estado de Desembolso', desc: loan.status === 'APPROVED' ? 'Monto enviado a cuenta' : (rejectionFound ? 'Inhabilitado' : 'Pendiente de aprobación') }
                    ].map((item) => {
                      const isActive = getStatusStep(loan.status) >= item.step;
                      const isError = rejectionFound && item.step >= 3;
                      return (
                        <div key={item.step} className="flex items-start space-x-4 relative z-10">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-500 ${
                            isError ? 'bg-red-500 text-white' : isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-100 scale-110' : 'bg-slate-200 text-slate-400'
                          }`}>
                            {isError ? (
                              <span className="font-black text-[10px]">X</span>
                            ) : isActive ? (
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg>
                            ) : (
                              <span className="text-[10px] font-black">{item.step}</span>
                            )}
                          </div>
                          <div>
                            <h5 className={`text-[10px] font-black uppercase tracking-tight ${isError ? 'text-red-600' : isActive ? 'text-slate-900' : 'text-slate-400'}`}>{item.label}</h5>
                            <p className="text-[9px] text-slate-400 font-medium leading-tight mt-0.5">{item.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-10 text-center bg-slate-50 rounded-[2.5rem] border border-slate-100">
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
                  <span className="text-xl">💳</span>
                </div>
                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Sin solicitudes de crédito</p>
                <Link to="/apply" className="text-blue-600 text-[10px] font-black uppercase mt-3 inline-block hover:underline">Solicitar microcrédito inicial</Link>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default CommunityActivity;
