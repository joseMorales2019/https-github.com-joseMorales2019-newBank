import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { Link } from 'react-router-dom';

const Payments: React.FC<{ user: any }> = ({ user }) => {
  const [activeLoans, setActiveLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [paymentVouchers, setPaymentVouchers] = useState<Record<string, string>>({});
  const [activeWompiId, setActiveWompiId] = useState<string | null>(null);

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
    if (streak > 1 && !isLate) bonus += 25; // Bono por racha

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

  const handlePayment = async (loan: any) => {
    const voucher = paymentVouchers[loan.id];
    if (!voucher) return alert("Sube el comprobante.");
    setProcessing(loan.id);
    try {
      const fileName = `${loan.id}_p.webp`;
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
      alert('Pago enviado (+100 pts si fue a tiempo)');
    } catch (err) { console.error(err); }
    finally { setProcessing(null); }
  };

  if (loading) return <div className="p-20 text-center uppercase font-black opacity-40">Cargando...</div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 pb-32">
      <h2 className="text-4xl font-black uppercase tracking-tighter mb-10">Billetera de Confianza</h2>
      <p className="text-sm text-slate-500 font-medium -mt-8 mb-4">Aqui puedes visualizar los pagos de tus prestaos, recuerda pagar a tiempo para no caer en mora, pagar intereses mas altos y penalidades</p>
      <p className="text-[10px] font-black text-blue-600 uppercase mb-10 tracking-widest leading-relaxed">para registrar un pago debe de realizar una transferencia con el valor total del monto adeudado a la cuenta del Banco Agricola 3720591608, enviar imagen de dicho comprobante y dar clic en el boton PAGAR AHORA.</p>
      <div className="space-y-6">
        {activeLoans.map(loan => {
          const breakdown = calculateTotal(loan);
          const isSent = loan.status === 'PAID';
          const isVerified = loan.status === 'VERIFIED';
          return (
            <div key={loan.id} className="bg-white p-8 rounded-[2rem] border shadow-xl relative overflow-hidden">
              {breakdown.isLate && !isVerified && <div className="absolute top-0 right-0 bg-red-600 text-white px-6 py-1 text-[10px] font-black uppercase">En Mora</div>}
              <div className="flex justify-between items-center mb-8">
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Préstamo ID: {loan.id.slice(0,8)}</span>
                  <h3 className="text-3xl font-black">${breakdown.total.toFixed(2)}</h3>
                </div>
              </div>

              {!isSent && !isVerified && (
                <div className="space-y-6">
                  {/* Sección de Pago con Wompi */}
                  <div className="p-6 bg-slate-50 rounded-2xl border-2 border-indigo-100 border-dashed text-center">
                    <h4 className="text-[10px] font-black uppercase text-indigo-600 mb-4 tracking-widest">Liquidación Electrónica (Wompi)</h4>
                    <div className="space-y-1 mb-6">
                      <div className="flex justify-between text-xs font-bold text-slate-500 uppercase">
                        <span>Capital:</span>
                        <span>${breakdown.capital.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-xs font-bold text-slate-500 uppercase">
                        <span>Interés:</span>
                        <span>${breakdown.interest.toFixed(2)}</span>
                      </div>
                      {breakdown.penalty > 0 && (
                        <div className="flex justify-between text-xs font-bold text-red-600 uppercase">
                          <span>Mora Actual:</span>
                          <span>+${breakdown.penalty.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="h-px bg-slate-200 my-2"></div>
                      <div className="flex justify-between text-base font-black text-slate-900 uppercase">
                        <span>Total a Pagar:</span>
                        <span>${breakdown.total.toFixed(2)}</span>
                      </div>
                    </div>
                    
                    <div className="flex justify-center mb-2">
                      <div 
                        className="wompi_button_widget" 
                        data-url-pago="https://pagos.wompi.sv/IntentoPago/Redirect?id=f1eab0a7-1913-4a27-bad4-b9f762fd8d36&esWidget=1" 
                        data-render="widget"
                      ></div>
                    </div>
                    <p className="text-[8px] text-slate-400 font-bold uppercase mt-2">Luego de pagar, debes subir tu comprobante abajo para validación final.</p>
                  </div>

                  <div className="relative py-2">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-100"></div></div>
                    <div className="relative flex justify-center text-[8px] font-black uppercase text-slate-300 bg-white px-2">O carga manual</div>
                  </div>

                  {/* Sección de Comprobante Manual */}
                  <div className="space-y-4">
                    <div className="p-4 border-2 border-dashed border-slate-200 rounded-xl">
                      <input type="file" onChange={e => {
                        const r = new FileReader(); r.onloadend = () => setPaymentVouchers(p => ({...p, [loan.id]: r.result as string}));
                        if(e.target.files?.[0]) r.readAsDataURL(e.target.files[0]);
                      }} className="text-[10px] w-full" />
                    </div>
                    <button 
                      onClick={() => handlePayment(loan)} 
                      disabled={processing === loan.id} 
                      className="w-full py-4 bg-blue-600 text-white rounded-xl font-black uppercase shadow-lg shadow-blue-100 hover:bg-blue-700 transition"
                    >
                      {processing === loan.id ? 'Procesando...' : 'Pagar Ahora (Subir Voucher)'}
                    </button>
                  </div>
                </div>
              )}
              {(isSent || isVerified) && <div className="text-center p-4 bg-slate-50 rounded-xl font-black uppercase text-xs opacity-60">Pago Procesado y en Revisión</div>}
            </div>
          );
        })}
        {activeLoans.length === 0 && (
          <div className="text-center py-20 border-2 border-dashed border-slate-200 rounded-[2rem] opacity-30 font-black uppercase text-xs tracking-widest">
            Sin préstamos activos
          </div>
        )}
      </div>
    </div>
  );
};

export default Payments;