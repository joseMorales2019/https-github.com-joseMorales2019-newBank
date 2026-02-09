
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';

const Savings: React.FC<{ user: any }> = ({ user }) => {
  const [amount, setAmount] = useState('');
  const [depositorName, setDepositorName] = useState(user?.full_name || '');
  const [depositorDui, setDepositorDui] = useState(user?.dui || '');
  const [voucherBase64, setVoucherBase64] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mySavings, setMySavings] = useState<any[]>([]);

  useEffect(() => {
    fetchMySavings();
  }, []);

  const calculateSavingTotal = (saving: any) => {
    if (!saving.approved_at) return saving.amount;
    const approvalDate = new Date(saving.approved_at);
    const now = new Date();
    const monthsDiff = (now.getFullYear() - approvalDate.getFullYear()) * 12 + (now.getMonth() - approvalDate.getMonth());
    const interest = Math.max(0, monthsDiff) * 0.01 * saving.amount;
    return saving.amount + interest;
  };

  const fetchMySavings = async () => {
    const { data } = await supabase
      .from('savings')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (data) setMySavings(data);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setVoucherBase64(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const reportSaving = async () => {
    if (!amount || !voucherBase64) {
      alert("Por favor completa todos los campos y sube el comprobante.");
      return;
    }
    setLoading(true);

    const now = new Date();
    const autoDate = now.toISOString().split('T')[0];
    const autoTime = now.toTimeString().split(' ')[0].substring(0, 5);

    try {
      const fileName = `ahorro_${user.id}_${Date.now()}.webp`;
      const byteCharacters = atob(voucherBase64.split(',')[1]);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'image/webp' });

      await supabase.storage.from('newBankImagesComprobantePagadoPrestamo').upload(fileName, blob);
      const { data: publicUrl } = supabase.storage.from('newBankImagesComprobantePagadoPrestamo').getPublicUrl(fileName);

      const { error } = await supabase.from('savings').insert({
        user_id: user.id,
        amount: parseFloat(amount),
        deposit_date: autoDate,
        deposit_time: autoTime,
        depositor_name: depositorName,
        depositor_dui: depositorDui,
        voucher_url: publicUrl.publicUrl,
        status: 'PENDING'
      });

      if (error) throw error;

      const mailto = `mailto:mejiajosemanuel.abc@gmail.com?subject=Reporte de Ahorro Manual - ${user.full_name}&body=${encodeURIComponent(
        `Detalles del Ahorro:\nUsuario: ${user.full_name}\nDUI: ${user.dui}\nMonto: $${amount}\nFecha: ${autoDate}\nHora: ${autoTime}\nDepositante: ${depositorName}\nComprobante: ${publicUrl.publicUrl}`
      )}`;
      window.location.href = mailto;

      alert("Reporte enviado exitosamente. Pendiente de aprobación.");
      setAmount('');
      setVoucherBase64(null);
      fetchMySavings();
    } catch (err) {
      console.error(err);
      alert("Error al reportar ahorro.");
    } finally {
      setLoading(false);
    }
  };

  const requestTransfer = async (savingId: string) => {
    if (!confirm("¿Deseas solicitar la devolución de este ahorro al administrador?")) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('savings')
        .update({ status: 'RETURN_REQUESTED' })
        .eq('id', savingId);
      
      if (error) throw error;
      alert("Solicitud enviada al administrador.");
      fetchMySavings();
    } catch (err) {
      console.error(err);
      alert("Error al solicitar devolución.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="mb-10">
        <h2 className="text-4xl font-black text-slate-900 tracking-tighter">Reporte y Gestión de Ahorros Manuales</h2>
        <p className="text-slate-500 font-medium mt-2">Construye tu fondo y aumenta tu capacidad de crédito.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
        <div className="bg-white p-8 rounded-[2rem] shadow-xl border border-slate-100">
          <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="text-blue-600 text-2xl">💰</span> Reportar Nuevo Abono
          </h3>
          
          <div className="space-y-4">
            <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 text-[10px] font-bold text-blue-700">
              Realizar transferencia a la cuenta del Banco Agrícola 3720591608
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Monto a ahorrar</label>
              <input 
                type="number" 
                placeholder="0.00" 
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500 font-bold" 
                value={amount} 
                onChange={e => setAmount(e.target.value)} 
              />
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Nombre que realiza el abono</label>
              <input 
                type="text" 
                placeholder="Nombre completo" 
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500 font-bold" 
                value={depositorName} 
                onChange={e => setDepositorName(e.target.value)} 
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Número de DUI</label>
              <input 
                type="text" 
                placeholder="00000000-0" 
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500 font-bold" 
                value={depositorDui} 
                onChange={e => setDepositorDui(e.target.value)} 
              />
            </div>
            
            <div className="border-2 border-dashed border-slate-200 p-6 rounded-xl text-center hover:bg-slate-50 transition cursor-pointer">
              <input type="file" className="hidden" id="saving-voucher" onChange={handleFile} />
              <label htmlFor="saving-voucher" className="cursor-pointer text-xs font-black uppercase text-blue-600">
                {voucherBase64 ? "✓ Comprobante Cargado" : "Subir Captura de la Transferencia"}
              </label>
            </div>

            <button 
              onClick={reportSaving}
              disabled={loading}
              className="w-full bg-blue-600 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-xl hover:bg-blue-700 transition"
            >
              {loading ? "Registrando..." : "Reportar Ahorro"}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-bold">Mis Ahorros Registrados</h3>
          {mySavings.map(s => {
            const total = calculateSavingTotal(s);
            return (
              <div key={s.id} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                  <div className="flex flex-col">
                    <span className="text-xl font-black text-slate-900">${s.amount.toFixed(2)}</span>
                    {s.status === 'ACTIVE' && (
                      <span className="text-[10px] font-black text-green-600 uppercase tracking-widest mt-0.5">
                        Con Ganancias: ${total.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                    s.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 
                    s.status === 'PENDING' ? 'bg-orange-100 text-orange-700' : 
                    s.status === 'RETURN_REQUESTED' ? 'bg-blue-100 text-blue-700 animate-pulse' :
                    'bg-slate-100 text-slate-500'
                  }`}>
                    {s.status === 'ACTIVE' ? 'Activo' : s.status === 'PENDING' ? 'Pendiente' : s.status === 'RETURN_REQUESTED' ? 'Devolución Solicitada' : 'Devuelto'}
                  </span>
                </div>
                <p className="text-[8px] text-slate-300 font-bold uppercase mt-1">
                  Registrado el: {new Date(s.created_at).toLocaleDateString()}
                </p>
                
                {s.status === 'ACTIVE' && (
                  <button 
                    onClick={() => requestTransfer(s.id)}
                    disabled={loading}
                    className="mt-4 w-full bg-slate-900 text-white py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-black transition shadow-md"
                  >
                    Solicitar Transferencia
                  </button>
                )}
                
                {s.status === 'RETURN_REQUESTED' && (
                  <div className="mt-4 p-2.5 bg-blue-50 rounded-lg text-center border border-blue-100">
                    <span className="text-[9px] font-black text-blue-600 uppercase tracking-tighter italic">El administrador procesará tu devolución a la brevedad</span>
                  </div>
                )}
              </div>
            );
          })}
          {mySavings.length === 0 && (
            <div className="p-10 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-100">
              <span className="text-slate-300 text-xs font-bold uppercase tracking-widest">Aún no tienes ahorros registrados</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Savings;
