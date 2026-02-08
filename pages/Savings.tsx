
// Fix: Completed the missing JSX structure and added the default export for the Savings component.
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';

const Savings: React.FC<{ user: any }> = ({ user }) => {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [depositorName, setDepositorName] = useState(user?.full_name || '');
  const [depositorDui, setDepositorDui] = useState(user?.dui || '');
  const [voucherBase64, setVoucherBase64] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mySavings, setMySavings] = useState<any[]>([]);

  useEffect(() => {
    fetchMySavings();
  }, []);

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
    if (!amount || !date || !time || !voucherBase64) {
      alert("Por favor completa todos los campos y sube el comprobante.");
      return;
    }
    setLoading(true);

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
        deposit_date: date,
        deposit_time: time,
        depositor_name: depositorName,
        depositor_dui: depositorDui,
        voucher_url: publicUrl.publicUrl,
        status: 'PENDING'
      });

      if (error) throw error;

      // Al dar clic en el botón "Reportar Ahorro", el sistema envía automáticamente un correo electrónico
      const mailto = `mailto:mejiajosemanuel.abc@gmail.com?subject=Reporte de Ahorro Manual - ${user.full_name}&body=${encodeURIComponent(
        `Detalles del Ahorro:\nUsuario: ${user.full_name}\nDUI: ${user.dui}\nMonto: $${amount}\nFecha: ${date}\nHora: ${time}\nDepositante: ${depositorName}\nComprobante: ${publicUrl.publicUrl}`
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
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500" 
                value={amount} 
                onChange={e => setAmount(e.target.value)} 
              />
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Fecha de abono</label>
                <input 
                  type="date" 
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500" 
                  value={date} 
                  onChange={e => setDate(e.target.value)} 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Hora de abono</label>
                <input 
                  type="time" 
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500" 
                  value={time} 
                  onChange={e => setTime(e.target.value)} 
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Nombre que realiza el abono</label>
              <input 
                type="text" 
                placeholder="Nombre completo" 
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500" 
                value={depositorName} 
                onChange={e => setDepositorName(e.target.value)} 
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Número de DUI</label>
              <input 
                type="text" 
                placeholder="00000000-0" 
                className="w-full px-4 py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500" 
                value={depositorDui} 
                onChange={e => setDepositorDui(e.target.value)} 
              />
            </div>
            
            <div className="border-2 border-dashed border-slate-200 p-4 rounded-xl text-center">
              <input type="file" className="hidden" id="saving-voucher" onChange={handleFile} />
              <label htmlFor="saving-voucher" className="cursor-pointer text-xs font-black uppercase text-blue-600">
                {voucherBase64 ? "✓ Comprobante Seleccionado" : "Seleccionar Imagen del Comprobante"}
              </label>
            </div>

            <button 
              onClick={reportSaving}
              disabled={loading}
              className="w-full bg-blue-600 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-xl hover:bg-blue-700 transition"
            >
              {loading ? "Procesando..." : "Reportar Ahorro"}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-bold">Mis Ahorros Registrados</h3>
          {mySavings.map(s => (
            <div key={s.id} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xl font-black text-slate-900">${s.amount.toFixed(2)}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  s.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 
                  s.status === 'PENDING' ? 'bg-orange-100 text-orange-700' : 
                  'bg-slate-100 text-slate-500'
                }`}>
                  {s.status === 'ACTIVE' ? 'Activo' : s.status === 'PENDING' ? 'Pendiente de aprobación' : 'Devuelto'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                Estado: {s.status === 'PENDING' ? 'Pendiente de aprobación' : (s.status === 'ACTIVE' ? 'Activo' : 'Devuelto')}
              </p>
              <p className="text-[8px] text-slate-300 font-bold uppercase mt-1">
                Registrado el: {new Date(s.created_at).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Savings;
