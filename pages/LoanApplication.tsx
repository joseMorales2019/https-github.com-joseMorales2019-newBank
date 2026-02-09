
import React, { useState, useRef, useEffect } from 'react';
import { analyzeReliability, ReliabilityAnalysis } from '../services/geminiService';
import { supabase } from '../supabase';
import { Link } from 'react-router-dom';

const LoanApplication: React.FC<{ user: any }> = ({ user }) => {
  const [step, setStep] = useState(0); // 0 means checking requirements
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<ReliabilityAnalysis | null>(null);
  const [error, setError] = useState('');
  const [approvedCount, setApprovedCount] = useState(0);
  const [isRejected, setIsRejected] = useState(false);
  const [checkingReqs, setCheckingReqs] = useState(true);
  const [references, setReferences] = useState<string[]>(['', '', '', '', '']);
  const [foundRefs, setFoundRefs] = useState<(any | null)[]>([null, null, null, null, null]);
  const [paymentDate, setPaymentDate] = useState('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const checkTrustStatus = async () => {
      setCheckingReqs(true);
      try {
        // 1. Verificar si ha sido reportado negativamente
        const { data: rejections } = await supabase
          .from('community_references')
          .select('id')
          .eq('applicant_id', user.id)
          .eq('is_trustworthy', false)
          .not('comments', 'is', null)
          .limit(1);

        if (rejections && rejections.length > 0) {
          setIsRejected(true);
          setStep(-2); // Explicit rejection state
          return;
        }

        // 2. Verificar conteo de avales aprobados
        const { count, error: countErr } = await supabase
          .from('community_references')
          .select('*', { count: 'exact', head: true })
          .eq('applicant_id', user.id)
          .eq('is_trustworthy', true);
        
        if (countErr) throw countErr;
        setApprovedCount(count || 0);
        
        if ((count || 0) >= 5) {
          setStep(1);
        } else {
          setStep(-1); // Insufficient validation state
        }
      } catch (err) {
        console.error("Error verificando estatus de confianza:", err);
      } finally {
        setCheckingReqs(false);
      }
    };
    checkTrustStatus();
  }, [user.id]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError('No se pudo acceder a la cámara o micrófono. Por favor, otorga los permisos.');
    }
  };

  const captureAndAnalyze = async () => {
    setLoading(true);
    setError('');
    
    if (canvasRef.current && videoRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        context.drawImage(videoRef.current, 0, 0, 640, 480);
        const imageData = canvasRef.current.toDataURL('image/jpeg');
        
        try {
          const result = await analyzeReliability(
            "Analyze this borrower's facial expressions and reliability. They are requesting a $25 loan. Look for stress, honesty, and emotional stability.",
            imageData
          );
          setAnalysis(result);
          setStep(3);
        } catch (err) {
          setError('Error en el análisis de IA. Intenta de nuevo.');
        }
      }
    }
    setLoading(false);
  };

  const searchReference = async (index: number, query: string) => {
    const cleanQuery = query.replace(/[-\s]/g, '');
    if (cleanQuery.length < 3) return;

    // Reset current found for this index
    const resetFound = [...foundRefs];
    resetFound[index] = null;
    setFoundRefs(resetFound);

    // 1. Evitar duplicados en los campos de referencia
    const otherReferences = references.filter((r, idx) => idx !== index && r.trim() !== '');
    if (otherReferences.some(r => r.replace(/[-\s]/g, '') === cleanQuery)) {
      const newFound = [...foundRefs];
      newFound[index] = { is_invalid: true, error_msg: 'Duplicado' };
      setFoundRefs(newFound);
      return;
    }

    // 2. Buscar perfil
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, dui')
      .or(`dui.eq.${query},dui.eq.${cleanQuery},full_name.ilike.%${query}%`)
      .limit(1)
      .single();
    
    if (profile) {
      // 3. Validar si el perfil es el mismo usuario
      if (profile.id === user.id) {
        const newFound = [...foundRefs];
        newFound[index] = { is_invalid: true, error_msg: 'Eres tú' };
        setFoundRefs(newFound);
        return;
      }

      // 4. Verificar si la cuenta de la referencia está inactiva por no ser confiable
      const { data: rejections } = await supabase
        .from('community_references')
        .select('id')
        .eq('applicant_id', profile.id)
        .eq('is_trustworthy', false)
        .not('comments', 'is', null)
        .limit(1);

      if (rejections && rejections.length > 0) {
        const newFound = [...foundRefs];
        newFound[index] = { is_invalid: true, error_msg: 'Inactiva/No confiable' };
        setFoundRefs(newFound);
        return;
      }

      const newFound = [...foundRefs];
      newFound[index] = profile;
      setFoundRefs(newFound);
    }
  };

  const submitApplication = async () => {
    // Validar duplicados finales por seguridad
    const cleanRefs = references.map(r => r.replace(/[-\s]/g, '')).filter(r => r !== '');
    if (new Set(cleanRefs).size !== cleanRefs.length) {
      setError('No puedes usar el mismo DUI para múltiples referencias.');
      return;
    }

    if (!paymentDate) {
      setError('Por favor selecciona una fecha de pago prometida.');
      return;
    }

    setLoading(true);
    try {
      const { data: loan, error: loanError } = await supabase.from('loans').insert({
        user_id: user.id,
        amount: 25.00,
        status: analysis?.is_trustworthy ? 'APPROVED' : 'PENDING',
        due_date: new Date(paymentDate + 'T12:00:00').toISOString(),
        analysis_score: analysis?.confidence_score,
        analysis_summary: analysis?.summary
      }).select().single();

      if (loanError) throw loanError;

      const refsToInsert = foundRefs
        .filter(ref => ref !== null && ref.id && !ref.is_invalid)
        .map(ref => ({
          applicant_id: user.id,
          referrer_id: ref.id,
          is_trustworthy: false,
          comments: null 
        }));

      if (refsToInsert.length > 0) {
        const { error: refError } = await supabase.from('community_references').insert(refsToInsert);
        if (refError) console.error("Error guardando referencias:", refError);
      }

      setStep(4);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (checkingReqs) {
    return (
      <div className="flex flex-col items-center justify-center p-32 space-y-4">
        <div className="w-12 h-12 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
        <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">Verificando estatus de confianza...</p>
      </div>
    );
  }

  if (step === -2) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 sm:py-24">
        <div className="bg-white rounded-[2.5rem] shadow-2xl border-4 border-red-500 p-8 sm:p-16 text-center">
          <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mb-4 tracking-tighter uppercase">Cuenta Inhabilitada</h2>
          <p className="text-slate-500 mb-8 text-sm sm:text-base leading-relaxed max-w-lg mx-auto font-medium">
            Tu cuenta no está habilitada para realizar préstamos por no haber tenido un resultado favorable en la verificación comunitaria.
          </p>
          <div className="space-y-4">
            <Link to="/comunidad" className="block w-full bg-slate-900 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-xl hover:bg-black transition text-sm">
              Ver Detalles en Validaciones
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (step === -1) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 sm:py-24">
        <div className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 p-8 sm:p-16 text-center">
          <div className="w-20 h-20 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mb-4 tracking-tighter uppercase">Validación Insuficiente</h2>
          <p className="text-slate-500 mb-8 text-sm sm:text-base leading-relaxed max-w-lg mx-auto font-medium">
            Tu perfil aún no cuenta con los <span className="text-blue-600 font-black">5 avales comunitarios</span> necesarios para solicitar préstamos. Actualmente tienes <span className="font-black text-slate-800">{approvedCount} de 5</span> avales aprobados.
          </p>
          <div className="space-y-4">
            <Link to="/comunidad" className="block w-full bg-blue-600 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-xl shadow-blue-100 hover:bg-blue-700 transition text-sm">
              Ver Mis Avales
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <div className="mb-8 sm:mb-12">
        <div className="flex justify-between mb-4">
          {[1, 2, 3, 4].map((s) => (
            <div 
              key={s} 
              className={`w-1/4 h-1.5 sm:h-2 rounded-full mx-0.5 sm:mx-1 transition-all duration-500 ${step >= s ? 'bg-blue-600' : 'bg-slate-200'}`}
            ></div>
          ))}
        </div>
        <h2 className="text-lg sm:text-2xl font-bold text-slate-900 text-center sm:text-left font-black uppercase tracking-tight">
          {step === 1 && "Verificación de Identidad"}
          {step === 2 && "Entrevista Biométrica (IA)"}
          {step === 3 && "Planificación y Aval Adicional"}
          {step === 4 && "Solicitud Finalizada"}
        </h2>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl border border-red-100 animate-bounce text-xs sm:text-sm font-bold">
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200">
          <p className="mb-6 text-slate-600 text-sm sm:text-base font-medium">Confirma tus documentos legales para continuar con la solicitud de microcrédito de $25.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8">
            <div className="p-4 border-2 border-dashed border-slate-200 rounded-xl hover:border-blue-400 transition cursor-pointer">
              <label className="block text-xs sm:text-sm font-black text-slate-700 mb-2 text-center uppercase tracking-widest cursor-pointer">
                DUI Frontal
                <input type="file" className="hidden" />
                <div className="mt-2 text-blue-600 text-[10px] sm:text-xs">Seleccionar Imagen</div>
              </label>
            </div>
            <div className="p-4 border-2 border-dashed border-slate-200 rounded-xl hover:border-blue-400 transition cursor-pointer">
              <label className="block text-xs sm:text-sm font-black text-slate-700 mb-2 text-center uppercase tracking-widest cursor-pointer">
                Ingresos / Recibo
                <input type="file" className="hidden" />
                <div className="mt-2 text-blue-600 text-[10px] sm:text-xs">Seleccionar Imagen</div>
              </label>
            </div>
          </div>
          <button 
            onClick={() => { setStep(2); startCamera(); }}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-black uppercase tracking-widest hover:bg-blue-700 shadow-lg shadow-blue-100 transition active:scale-[0.98] text-sm sm:text-base"
          >
            Iniciar Análisis Biométrico
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="bg-slate-900 rounded-2xl overflow-hidden shadow-2xl relative aspect-square sm:aspect-video flex flex-col items-center justify-center">
          <video ref={videoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
          <canvas ref={canvasRef} width="640" height="480" className="hidden" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex flex-col justify-end p-4 sm:p-8">
            <div className="text-white mb-4 sm:mb-6">
              <h3 className="text-base sm:text-xl font-black uppercase tracking-tight mb-1">Pregunta de Seguridad:</h3>
              <p className="text-slate-300 text-sm sm:text-lg italic font-medium">¿Para qué utilizarás este micro-préstamo de $25?</p>
            </div>
            <button 
              disabled={loading}
              onClick={captureAndAnalyze}
              className={`w-full py-4 rounded-xl font-black uppercase tracking-widest transition flex items-center justify-center space-x-2 text-sm sm:text-base ${
                loading ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 sm:w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>Analizando micro-expresiones...</span>
                </>
              ) : (
                <span>Finalizar y Procesar</span>
              )}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          {analysis && (
            <div className={`p-4 sm:p-6 rounded-2xl border ${analysis.is_trustworthy ? 'bg-green-50 border-green-200 text-green-800' : 'bg-orange-50 border-orange-200 text-orange-800'}`}>
              <div className="flex justify-between items-start">
                <h3 className="text-base sm:text-xl font-black uppercase tracking-tighter mb-2">Análisis de IA</h3>
                <span className="text-xl sm:text-2xl font-black">{analysis.confidence_score}% Confianza</span>
              </div>
              <p className="text-[10px] sm:text-sm font-bold opacity-90 mb-4 italic leading-tight">{analysis.summary}</p>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {analysis.detected_emotions.map(e => (
                  <span key={e} className="px-3 py-1 bg-white/60 text-[8px] sm:text-[10px] font-black uppercase rounded-full border border-current">{e}</span>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-base sm:text-xl font-black uppercase tracking-tighter mb-4 text-slate-900">Planificación de Pago</h3>
            <div className="mb-8 space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">¿En qué fecha realizarás tu abono al banco?</label>
              <input 
                type="date" 
                className="w-full px-5 py-3.5 rounded-xl border border-slate-200 outline-none focus:ring-4 focus:ring-blue-100 font-black text-sm text-slate-800"
                value={paymentDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setPaymentDate(e.target.value)}
              />
              <p className="text-[9px] text-slate-400 mt-1.5 italic font-bold ml-1">Define el día exacto en que depositarás los $30.00 finales.</p>
            </div>

            <h3 className="text-base sm:text-xl font-black uppercase tracking-tighter mb-2 text-slate-900">Avales de Respaldo</h3>
            <p className="text-[10px] sm:text-sm text-slate-500 mb-6 italic font-medium leading-tight">Busca y selecciona a 3 personas registradas en NewBank que den fe de tu honestidad para este pedido.</p>
            <div className="space-y-3">
              {references.map((ref, i) => (
                <div key={i} className="group flex flex-col space-y-1">
                  <div className="flex space-x-2">
                    <input 
                      type="text" 
                      placeholder={`Aval Adicional ${i+1}: Nombre o DUI`} 
                      className={`flex-grow px-4 py-3 text-xs sm:text-sm rounded-xl border font-bold outline-none focus:ring-4 focus:ring-blue-100 transition ${foundRefs[i]?.id && !foundRefs[i]?.is_invalid ? 'border-green-500 bg-green-50 text-green-700' : (foundRefs[i]?.is_invalid ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200')}`}
                      onChange={(e) => {
                        const newRefs = [...references];
                        newRefs[i] = e.target.value;
                        setReferences(newRefs);
                        if (e.target.value.length >= 3) searchReference(i, e.target.value);
                      }}
                    />
                    {foundRefs[i]?.id && !foundRefs[i]?.is_invalid && (
                      <div className="flex items-center text-green-600 font-black text-[11px] px-1 uppercase">✓ Valido</div>
                    )}
                    {foundRefs[i]?.is_invalid && (
                      <div className="flex items-center text-red-600 font-black text-[11px] px-1 uppercase tracking-tighter">⚠ {foundRefs[i]?.error_msg}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <button 
              disabled={loading || foundRefs.filter(r => r?.id && !r?.is_invalid).length < 3 || !paymentDate}
              onClick={submitApplication}
              className={`w-full mt-8 py-4 rounded-xl font-black uppercase tracking-widest transition shadow-xl text-sm sm:text-base ${
                loading || foundRefs.filter(r => r?.id && !r?.is_invalid).length < 3 || !paymentDate
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-200'
              }`}
            >
              {loading ? 'Sincronizando...' : 'Confirmar Pedido de $25'}
            </button>
            {(foundRefs.filter(r => r?.id && !r?.is_invalid).length < 3 || !paymentDate) && (
              <p className="text-center text-[10px] text-red-500 mt-4 font-black uppercase tracking-widest">
                {!paymentDate ? "Falta fecha de abono" : "Se requieren 3 avales para este préstamo"}
              </p>
            )}
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="bg-white p-8 sm:p-12 rounded-[3rem] shadow-2xl border border-slate-100 text-center animate-fade-in">
          <div className="w-20 h-20 sm:w-24 sm:h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
            <svg className="w-10 h-10 sm:w-12 sm:h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-slate-900 mb-3 tracking-tighter uppercase">¡Confirmado!</h2>
          <p className="text-sm sm:text-lg text-slate-500 mb-10 max-w-md mx-auto font-medium">
            Tu solicitud de microcrédito ha sido recibida y se encuentra en proceso de desembolso automático.
          </p>
          <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-[2rem] mb-10 shadow-2xl">
            <h4 className="font-black text-[11px] uppercase tracking-widest mb-4 opacity-60">Compromiso Financiero</h4>
            <div className="text-4xl sm:text-5xl font-black mb-4">$30.00 USD</div>
            <div className="text-[10px] font-black uppercase tracking-widest bg-white/10 px-4 py-2 rounded-xl inline-block">
              Fecha límite: {new Date(paymentDate + 'T12:00:00').toLocaleDateString()}
            </div>
          </div>
          <Link to="/" className="inline-block bg-blue-600 text-white px-10 py-4 rounded-xl font-black uppercase tracking-widest hover:bg-blue-700 transition shadow-lg shadow-blue-100 text-sm">
            Ir a Mi Billetera
          </Link>
        </div>
      )}
    </div>
  );
};

export default LoanApplication;
