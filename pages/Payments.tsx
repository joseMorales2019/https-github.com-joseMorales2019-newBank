import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';

const Payments: React.FC<{ user: any }> = ({ user }) => {
  const [activeLoans, setActiveLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [paymentVouchers, setPaymentVouchers] = useState<Record<string, string>>({});
  const [selectedLoanForPayment, setSelectedLoanForPayment] = useState<any | null>(null);

  const calculateTotal = (loan: any) => {
    const baseAmount = 25; const interest = 5; let penalty = 0;
    const dueDate = new Date(loan.due_date); const now = new Date();
    if (now > dueDate) {
      const monthsDiff = (now.getFullYear() - dueDate.getFullYear()) * 12 + (now.getMonth() - dueDate.getMonth());
      penalty = (Math.max(0, monthsDiff) + 1) * 10;
    }
    return { total: baseAmount + interest + penalty, capital: baseAmount, interest, penalty, isLate: penalty > 0 };
  };

  const updateScoreOnPayment = async (isLate: boolean) => {
    const { data: profile } = await supabase.from('profiles').select('reliability_score, consecutive_payments').eq('id', user.id).single();
    if (!profile) return;

    let bonus = isLate ? 0 : 100;
    let streak = isLate ? 0 : (profile.consecutive_payments || 0) + 1;
    if (streak > 1 && !isLate) bonus += 25;

    const newScore = Math.min(300, (profile.reliability_score || 0) + bonus);
    await supabase.from('profiles').update({ 
      reliability_score: newScore,
      consecutive_payments: streak 
    }).eq('id', user.id);
  };

  useEffect(() => {
    const fetchLoans = async () => {
      const { data } = await supabase.from('loans').select('*').eq('user_id', user.id).in('status', ['APPROVED', 'PENDING', 'PAID', 'DEFAULTED', 'VERIFIED']).order('created_at', { ascending: false });
      if (data) setActiveLoans(data); setLoading(false);
    };
    fetchLoans();
  }, [user.id]);

  useEffect(() => {
    if (selectedLoanForPayment) {
      const timer = setTimeout(() => {
        const oldScript = document.getElementById('wompi-script');
        if (oldScript) oldScript.remove();

        const script = document.createElement('script');
        script.id = 'wompi-script';
        script.src = "https://pagos.wompi.sv/js/wompi.pagos.js";
        script.async = true;
        document.body.appendChild(script);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [selectedLoanForPayment]);

  const handleReportVoucher = async (loan: any) => {
    const voucher = paymentVouchers[loan.id];
    if (!voucher) return alert("Por favor, sube la captura del comprobante.");
    setProcessing(loan.id);
    try {
      const fileName = `${loan.id}_p_${Date.now()}.webp`;
      const byteChars = atob(voucher.split(',')[1]);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
      await supabase.storage.from('newBankImagesComprobantePagadoPrestamo').upload(fileName, new Blob([bytes], { type: 'image/webp' }), { upsert: true });
      const url = supabase.storage.from('newBankImagesComprobantePagadoPrestamo').getPublicUrl(fileName).data.publicUrl;
      
      const { error } = await supabase.from('loans').update({ status: 'PAID', payment_voucher_url: url }).eq('id', loan.id);
      if (error) throw error;

      const breakdown = calculateTotal(loan);
      await updateScoreOnPayment(breakdown.isLate);
      
      setActiveLoans(prev => prev.map(l => l.id === loan.id ? { ...l, status: 'PAID', payment_voucher_url: url } : l));
      setSelectedLoanForPayment(null);
      alert('Pago reportado exitosamente.');
    } catch (err) { console.error(err); }
    finally { setProcessing(null); }
  };

  if (loading) return <div className="p-20 text-center uppercase font-black opacity-40 animate-pulse">Cargando Billetera...</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-12 bg-[#f8f9fa] min-h-screen">
      {!selectedLoanForPayment ? (
        <div className="max-w-4xl mx-auto">
          <div className="mb-12">
            <h2 className="text-4xl font-black uppercase tracking-tighter text-slate-900">Mis Pagos</h2>
            <p className="text-sm text-slate-500 font-medium mt-2">Gestiona y liquida tus préstamos activos de forma segura.</p>
          </div>
          <div className="grid grid-cols-1 gap-6">
            {activeLoans.map(loan => {
              const breakdown = calculateTotal(loan);
              const isSent = loan.status === 'PAID';
              const isVerified = loan.status === 'VERIFIED';

              return (
                <div key={loan.id} className="bg-white p-8 rounded-[2rem] border shadow-xl flex flex-col sm:flex-row justify-between items-center gap-6">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Referencia: {loan.id.slice(0,8)}</span>
                    <h3 className="text-3xl font-black text-slate-900 mt-1">${breakdown.total.toFixed(2)}</h3>
                    <div className="flex gap-2 mt-2">
                       <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${breakdown.isLate ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                         {breakdown.isLate ? 'Mora' : 'Al día'}
                       </span>
                    </div>
                  </div>
                  
                  {!isSent && !isVerified ? (
                    <button 
                      onClick={() => setSelectedLoanForPayment(loan)}
                      className="px-8 py-4 bg-blue-600 text-white rounded-xl font-black uppercase text-xs tracking-widest hover:bg-blue-700 transition shadow-lg shadow-blue-100"
                    >
                      Pagar con Wompi
                    </button>
                  ) : (
                    <div className="px-6 py-3 bg-slate-100 rounded-xl text-slate-400 text-xs font-black uppercase tracking-widest">
                      {isVerified ? '✓ Verificado' : 'En Revisión'}
                    </div>
                  )}
                </div>
              );
            })}
            {activeLoans.length === 0 && (
              <div className="py-20 text-center border-4 border-dashed rounded-[3rem] border-slate-200 opacity-40 font-black uppercase tracking-widest text-xs">
                No tienes deudas activas
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-8 animate-fade-in">
          {/* LADO IZQUIERDO: DETALLE PRODUCTO */}
          <div className="lg:w-7/12 bg-white p-8 sm:p-12 rounded-lg shadow-sm border border-slate-200">
            <h1 className="text-3xl font-bold text-slate-800 mb-8">Micro-Préstamo NewBank</h1>
            
            <div className="flex gap-6 mb-10">
              <div className="flex-1">
                <label className="text-xs font-bold text-slate-400 mb-1 block">Precio</label>
                <div className="flex items-center border rounded p-2 bg-slate-50">
                  <span className="text-slate-400 font-bold mr-2">$</span>
                  <input readOnly value={calculateTotal(selectedLoanForPayment).total.toFixed(2)} className="w-full bg-transparent font-bold text-slate-600 outline-none" />
                </div>
              </div>
              <div className="w-24">
                <label className="text-xs font-bold text-slate-400 mb-1 block">Cantidad</label>
                <input readOnly value="1" className="w-full border rounded p-2 bg-slate-50 text-center font-bold text-slate-600 outline-none" />
              </div>
            </div>

            <div className="mb-10 flex justify-center">
              <div className="w-full max-w-sm aspect-square bg-slate-100 rounded-lg flex items-center justify-center relative overflow-hidden group">
                <div className="w-32 h-32 bg-blue-600 rounded-3xl shadow-2xl flex items-center justify-center text-white font-black text-5xl">NB</div>
                <div className="absolute bottom-4 right-4 flex gap-2">
                   {[1,2,3,4].map(i => <div key={i} className="w-12 h-12 bg-white border border-slate-200 rounded shadow-sm"></div>)}
                </div>
              </div>
            </div>

            <div className="border-t pt-8">
               <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-4">DESCRIPCIÓN</h3>
               <ul className="space-y-2 text-sm text-slate-500 list-disc pl-5">
                  <li>Micro-Crédito Comunitario de Desembolso Inmediato.</li>
                  <li>Inclusión financiera para comunidades locales.</li>
                  <li>Respaldo mediante score de confianza radical.</li>
                  <li>Términos y condiciones aplicables según contrato.</li>
               </ul>
               <button className="mt-6 flex items-center gap-2 text-xs font-black text-blue-600 uppercase tracking-widest hover:underline">
                 <span>▼ VER MÁS</span>
               </button>
            </div>
          </div>

          {/* LADO DERECHO: CHECKOUT WOMPI */}
          <div className="lg:w-5/12 space-y-6">
            <div className="bg-white rounded-lg shadow-xl border border-slate-100 overflow-hidden">
              <div className="p-4 border-b border-slate-100">
                 <h3 className="text-sm font-bold text-slate-600">Fan Page NewBank</h3>
              </div>
              
              <div className="p-4 mx-4 mt-4 bg-[#fff9db] border border-[#ffec99] rounded text-[10px] text-[#856404] font-bold">
                <span className="mr-1">⚠️</span> 
                Esta no es una transacción real ya que el aplicativo esta en modo de desarrollo
              </div>

              <div className="p-8">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 border-b pb-1">INFORMACIÓN DE PAGO</h4>
                
                {/* Wompi Widget */}
                <div className="wompi-container mb-8">
                  <div 
                    className="wompi_button_widget" 
                    data-url-pago="https://pagos.wompi.sv/IntentoPago/Redirect?id=f1eab0a7-1913-4a27-bad4-b9f762fd8d36&esWidget=1" 
                    data-render="widget"
                  ></div>
                </div>

                <div className="border-t pt-6">
                   <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">DATOS ADICIONALES PEDIDO</h4>
                   <div className="mb-4">
                     <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 block">Email comprador</label>
                     <input readOnly value={user.email} className="w-full border rounded p-3 text-xs font-bold text-slate-400 bg-slate-50" />
                   </div>
                   <div className="flex items-center gap-2">
                     <input type="checkbox" defaultChecked className="rounded border-slate-300 text-blue-600" />
                     <span className="text-[10px] font-bold text-slate-500">He leído y acepto los <span className="text-blue-600 cursor-pointer underline">términos y condiciones</span></span>
                   </div>
                </div>
              </div>
            </div>

            {/* OPCIÓN DE RESPALDO: SUBIR COMPROBANTE MANUAL */}
            <div className="bg-white p-8 rounded-2xl border shadow-sm">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Reportar por Comprobante</h4>
              <p className="text-[10px] text-slate-400 mb-4 leading-relaxed">Si realizaste una transferencia directa o el widget falló, sube tu captura aquí.</p>
              <div className="space-y-4">
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center">
                  <input 
                    type="file" 
                    onChange={e => {
                      const r = new FileReader(); r.onloadend = () => setPaymentVouchers(p => ({...p, [selectedLoanForPayment.id]: r.result as string}));
                      if(e.target.files?.[0]) r.readAsDataURL(e.target.files[0]);
                    }} 
                    className="text-[10px] w-full cursor-pointer" 
                  />
                  {paymentVouchers[selectedLoanForPayment.id] && (
                    <img src={paymentVouchers[selectedLoanForPayment.id]} alt="Preview" className="mt-4 h-24 mx-auto rounded shadow-sm" />
                  )}
                </div>
                <button 
                  onClick={() => handleReportVoucher(selectedLoanForPayment)}
                  disabled={!paymentVouchers[selectedLoanForPayment.id] || processing === selectedLoanForPayment.id}
                  className="w-full py-4 bg-slate-900 text-white rounded-xl font-black uppercase text-xs shadow-lg hover:bg-black transition disabled:opacity-30"
                >
                  {processing === selectedLoanForPayment.id ? 'Reportando...' : 'Reportar Comprobante'}
                </button>
              </div>
            </div>

            <button 
              onClick={() => setSelectedLoanForPayment(null)}
              className="w-full py-3 text-slate-400 font-black uppercase text-[10px] tracking-widest hover:text-slate-600 transition"
            >
              ← Cancelar y Volver
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Payments;