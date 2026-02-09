
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { Link } from 'react-router-dom';

const Payments: React.FC<{ user: any }> = ({ user }) => {
  const [activeLoans, setActiveLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [paymentVouchers, setPaymentVouchers] = useState<Record<string, string>>({});

  const calculateTotal = (loan: any) => {
    const baseAmount = 25;
    const interest = 5; // 20% de $25
    let penalty = 0;
    
    const dueDate = new Date(loan.due_date);
    const now = new Date();
    
    if (now > dueDate) {
      const monthsDiff = (now.getFullYear() - dueDate.getFullYear()) * 12 + (now.getMonth() - dueDate.getMonth());
      penalty = (Math.max(0, monthsDiff) + 1) * 10;
    }
    
    return {
      total: baseAmount + interest + penalty,
      capital: baseAmount,
      interest: interest,
      penalty: penalty,
      isLate: penalty > 0
    };
  };

  const base64ToBlob = (base64: string, contentType: string) => {
    const byteCharacters = atob(base64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
  };

  const convertToWebP = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject('No ctx');
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/webp', 0.8));
        };
      };
      reader.onerror = reject;
    });
  };

  useEffect(() => {
    const fetchLoans = async () => {
      const { data } = await supabase
        .from('loans')
        .select('*')
        .eq('user_id', user.id)
        .in('status', ['APPROVED', 'PENDING', 'PAID', 'DEFAULTED', 'VERIFIED'])
        .order('created_at', { ascending: false });
      
      if (data) setActiveLoans(data);
      setLoading(false);
    };
    fetchLoans();
  }, [user.id]);

  const handleVoucherFile = async (loanId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const webpData = await convertToWebP(file);
        setPaymentVouchers(prev => ({ ...prev, [loanId]: webpData }));
      } catch (err) {
        console.error("Error converting to WebP:", err);
      }
    }
  };

  const handlePayment = async (loanId: string) => {
    const voucherBase64 = paymentVouchers[loanId];
    if (!voucherBase64) {
      alert("Por favor, selecciona primero el comprobante de pago.");
      return;
    }

    setProcessing(loanId);
    try {
      let paymentVoucherUrl = null;

      const blob = base64ToBlob(voucherBase64, 'image/webp');
      const fileName = `${loanId}_pagado.webp`;
      await supabase.storage.from('newBankImagesComprobantePagadoPrestamo').upload(fileName, blob, { upsert: true });
      paymentVoucherUrl = supabase.storage.from('newBankImagesComprobantePagadoPrestamo').getPublicUrl(fileName).data.publicUrl;

      const { error } = await supabase
        .from('loans')
        .update({ 
          status: 'PAID',
          payment_voucher_url: paymentVoucherUrl
        })
        .eq('id', loanId);
      
      if (error) throw error;
      
      setActiveLoans(prev => prev.map(l => l.id === loanId ? { ...l, status: 'PAID', payment_voucher_url: paymentVoucherUrl } : l));
      alert('Pago enviado a revisión. El administrador confirmará el depósito pronto.');
    } catch (err: any) {
      console.error(err);
      alert('Error al procesar el pago.');
    } finally {
      setProcessing(null);
    }
  };

  if (loading) return <div className="p-20 text-center animate-pulse font-black uppercase tracking-widest text-slate-400 text-xs">Sincronizando estados financieros...</div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="mb-10">
        <h2 className="text-4xl font-black text-slate-900 tracking-tighter">Mi Billetera</h2>
        <p className="text-slate-500 font-medium mt-2">Mantén tu score de confiabilidad alto pagando a tiempo.</p>
      </div>

      {activeLoans.length > 0 ? (
        <div className="space-y-6">
          {activeLoans.map(loan => {
            const breakdown = calculateTotal(loan);
            const isSent = loan.status === 'PAID';
            const isVerified = loan.status === 'VERIFIED';
            
            return (
              <div key={loan.id} className={`bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border overflow-hidden ${isVerified ? 'border-green-200' : isSent ? 'border-blue-200 opacity-90' : 'border-slate-100'}`}>
                <div className="p-8">
                  <div className="flex justify-between items-start mb-10">
                    <div>
                      <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-3 ${
                        isVerified ? 'bg-green-600 text-white' :
                        isSent ? 'bg-blue-600 text-white animate-pulse' : 
                        loan.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                      }`}>
                        {isVerified ? 'Pagado Exitosamente' : isSent ? 'Voucher en Verificación' : loan.status === 'APPROVED' ? 'Desembolsado' : 'En Revisión'}
                      </span>
                      <h3 className="text-3xl font-black text-slate-900">ID: {loan.id.slice(0,8).toUpperCase()}</h3>
                      <p className="text-xs text-slate-400 mt-1 font-bold">Vence: {new Date(loan.due_date).toLocaleDateString()}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-400 uppercase mb-1">Total a Pagar</div>
                      <div className={`text-4xl font-black ${isVerified ? 'text-green-600' : breakdown.isLate ? 'text-red-600' : 'text-slate-900'}`}>${breakdown.total.toFixed(2)}</div>
                    </div>
                  </div>

                  {!isSent && !isVerified && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
                        <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                          <h4 className="text-[10px] font-black text-slate-400 uppercase mb-4 tracking-widest">Canales de Pago Oficiales</h4>
                          <ul className="space-y-3">
                            <li className="flex justify-between items-center text-sm p-3 bg-white rounded-xl border border-blue-100">
                              <span className="font-bold text-slate-600">Banco Agrícola:</span>
                              <span className="font-mono text-blue-600 font-black">3720591608</span>
                            </li>
                            <li className="flex justify-between items-center text-xs p-2">
                              <span className="font-bold text-slate-500 italic">Desglose:</span>
                              <span className="text-slate-400">$25 Cap + $5 Int {breakdown.penalty > 0 && `+ $${breakdown.penalty} Mora`}</span>
                            </li>
                          </ul>
                        </div>
                        
                        <div className="bg-white p-6 rounded-3xl border border-slate-100 flex flex-col items-center justify-center border-dashed border-2">
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-4 text-center">Sube tu Comprobante</p>
                          <label className="cursor-pointer bg-slate-900 text-white px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-black transition text-center">
                            Seleccionar Archivo
                            <input type="file" className="hidden" accept="image/*" onChange={(e) => handleVoucherFile(loan.id, e)} />
                          </label>
                          {paymentVouchers[loan.id] && (
                            <div className="mt-4 flex items-center gap-2">
                              <img src={paymentVouchers[loan.id]} alt="Voucher" className="w-10 h-10 object-cover rounded-lg border" />
                              <span className="text-[10px] font-black text-green-600 uppercase">✓ Cargado</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <button 
                        onClick={() => handlePayment(loan.id)}
                        disabled={processing === loan.id || !paymentVouchers[loan.id]}
                        className={`w-full py-5 rounded-2xl font-black uppercase tracking-widest transition shadow-xl ${
                          processing === loan.id || !paymentVouchers[loan.id]
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100'
                        }`}
                      >
                        {processing === loan.id ? 'Sincronizando Transacción...' : 'Confirmar Pago Efectuado'}
                      </button>
                    </>
                  )}

                  {isSent && (
                    <div className="bg-blue-50 p-6 rounded-3xl border border-blue-100 text-center">
                      <p className="text-blue-700 font-bold text-sm">Tu comprobante está siendo revisado por nuestro equipo contable.</p>
                      <p className="text-[10px] text-blue-500 mt-2 uppercase font-black tracking-widest">Recibirás una notificación cuando se registre correctamente</p>
                    </div>
                  )}

                  {isVerified && (
                    <div className="bg-green-50 p-6 rounded-3xl border border-green-100 text-center">
                      <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                      </div>
                      <p className="text-green-700 font-bold text-sm">¡Préstamo Pagado y Verificado!</p>
                      <p className="text-[10px] text-green-500 mt-2 uppercase font-black tracking-widest">Tu confiabilidad ha aumentado. Gracias por ser un usuario responsable.</p>
                    </div>
                  )}

                  {breakdown.isLate && !isSent && !isVerified && (
                    <div className="mt-4 p-3 bg-red-50 rounded-xl border border-red-100">
                      <p className="text-[10px] text-red-600 font-black uppercase text-center tracking-widest">
                        Préstamo vencido: Se aplicó penalización de $10.00 por mes de mora.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white p-16 rounded-[3rem] border-2 border-dashed border-slate-100 text-center">
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-slate-400">No tienes préstamos registrados</h3>
          <Link to="/apply" className="mt-4 inline-block text-blue-600 font-black uppercase tracking-widest text-xs hover:underline">¿Necesitas un crédito de $25?</Link>
        </div>
      )}
    </div>
  );
};

export default Payments;
