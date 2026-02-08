
import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { supabase } from '../supabase';

const Admin: React.FC<{ user: any }> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'users' | 'disputes' | 'approvals' | 'active_loans' | 'verify_payments'>('dashboard');
  const [stats, setStats] = useState({
    total_loans: 0,
    active_loans: 0,
    defaulted_loans: 0,
    total_disbursed: 0
  });
  const [users, setUsers] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [approvedLoans, setApprovedLoans] = useState<any[]>([]);
  const [activeLoansList, setActiveLoansList] = useState<any[]>([]);
  const [verifyPaymentsList, setVerifyPaymentsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<Record<string, string>>({});

  const calculateTotalDue = (loan: any) => {
    const baseAmount = 25;
    const interest = 5;
    let penalty = 0;
    const dueDate = new Date(loan.due_date);
    const now = new Date();
    if (now > dueDate) {
      const monthsDiff = (now.getFullYear() - dueDate.getFullYear()) * 12 + (now.getMonth() - dueDate.getMonth());
      penalty = (Math.max(0, monthsDiff) + 1) * 10;
    }
    return baseAmount + interest + penalty;
  };

  const handleSendReminder = (loan: any) => {
    const total = calculateTotalDue(loan);
    const message = `Hola ${loan.user?.full_name}, te recordamos que tu préstamo de $25.00 en TrustLoan AI venció el ${new Date(loan.due_date).toLocaleDateString()}. El total adeudado a la fecha es de $${total.toFixed(2)} (Incluye 20% interes y mora acumulada). Por favor realiza el pago a la cuenta del Banco Agrícola 3720591608 y sube tu comprobante en la app.`;
    
    // Abrir cliente de correo o whatsapp (simulado con mailto)
    const mailto = `mailto:${loan.user?.email}?subject=Recordatorio de Pago TrustLoan&body=${encodeURIComponent(message)}`;
    window.location.href = mailto;
  };

  const handleReportInconsistency = async (loan: any) => {
    if (!confirm(`¿Reportar inconsistencia para ${loan.user?.full_name}? El préstamo volverá a estado Pendiente de Pago.`)) return;
    
    setActionLoading(loan.id);
    try {
      const { error } = await supabase
        .from('loans')
        .update({ status: 'APPROVED', payment_voucher_url: null })
        .eq('id', loan.id);
      
      if (error) throw error;
      
      const message = `Hola ${loan.user?.full_name}, hemos detectado una inconsistencia en el comprobante de pago enviado para tu préstamo. Tu solicitud ha sido marcada nuevamente como PENDIENTE DE PAGO. Por favor revisa los datos y vuelve a subir el comprobante correcto.`;
      const mailto = `mailto:${loan.user?.email}?subject=Inconsistencia en Pago TrustLoan&body=${encodeURIComponent(message)}`;
      window.location.href = mailto;
      
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmPayment = async (loanId: string) => {
    if (!confirm("¿Confirmar que este pago se ha recibido correctamente en el banco?")) return;
    
    setActionLoading(loanId);
    try {
      const { error } = await supabase
        .from('loans')
        .update({ status: 'VERIFIED' })
        .eq('id', loanId);
      
      if (error) throw error;
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleHide = async (profileId: string, currentStatus: boolean) => {
    setActionLoading(profileId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_hidden: !currentStatus })
        .eq('id', profileId);
      
      if (error) throw error;
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleSetTrustworthy = async (profileId: string) => {
    setActionLoading(profileId);
    
    // Actualización optimista inmediata
    setUsers(prev => prev.map(u => u.id === profileId ? { ...u, reliability_score: 100, calculated_status: 'Solvente' } : u));
    
    try {
      // 1. Actualizar el score de confiabilidad
      await supabase
        .from('profiles')
        .update({ reliability_score: 100 })
        .eq('id', profileId);
      
      // 2. Limpiar préstamos en mora (esto quita el estado "Moroso" de la lista pública y dashboard)
      await supabase
        .from('loans')
        .update({ status: 'PAID' })
        .eq('user_id', profileId)
        .eq('status', 'DEFAULTED');

      // 3. Limpiar referencias negativas (esto quita el bloqueo de "Cuenta Inhabilitada" en LoanApplication.tsx)
      await supabase
        .from('community_references')
        .update({ 
          is_trustworthy: true, 
          comments: 'Perfil rehabilitado manualmente por Administración.' 
        })
        .eq('applicant_id', profileId);

      // Sincronizar datos globales
      await fetchAdminData();
    } catch (err) {
      console.error("Error al rehabilitar usuario:", err);
      await fetchAdminData();
    } finally {
      setActionLoading(null);
    }
  };

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const { count: total } = await supabase.from('loans').select('*', { count: 'exact', head: true });
      const { count: active } = await supabase.from('loans').select('*', { count: 'exact', head: true }).eq('status', 'APPROVED');
      const { count: defaulted } = await supabase.from('loans').select('*', { count: 'exact', head: true }).eq('status', 'DEFAULTED');
      const { data: disbursed } = await supabase.from('loans').select('amount').eq('status', 'APPROVED');
      
      const totalAmount = disbursed?.reduce((acc, curr) => acc + Number(curr.amount), 0) || 0;

      setStats({
        total_loans: total || 0,
        active_loans: active || 0,
        defaulted_loans: defaulted || 0,
        total_disbursed: totalAmount
      });

      const { data: profiles } = await supabase.from('profiles').select('*');
      const { data: allLoans } = await supabase.from('loans').select('*').order('created_at', { ascending: false });

      if (profiles && allLoans) {
        const usersWithStatus = profiles.map(profile => {
          const userLoans = allLoans.filter(l => l.user_id === profile.id);
          let status = 'Solvente';
          if (userLoans.some(l => l.status === 'DEFAULTED')) status = 'Moroso';
          else if (userLoans.some(l => l.status === 'APPROVED' || l.status === 'PENDING')) status = 'Pendiente';
          
          return { ...profile, calculated_status: status };
        });
        setUsers(usersWithStatus);

        const toApprove = allLoans
          .filter(l => l.status === 'PENDING')
          .map(l => ({
            ...l,
            user: profiles.find(p => p.id === l.user_id)
          }))
          .filter(l => l.user && (l.analysis_score || 0) >= 50);
        setApprovedLoans(toApprove);

        const activeList = allLoans
          .filter(l => l.status === 'APPROVED' || l.status === 'DEFAULTED')
          .map(l => ({
            ...l,
            user: profiles.find(p => p.id === l.user_id)
          }));
        setActiveLoansList(activeList);

        const verifyList = allLoans
          .filter(l => l.status === 'PAID')
          .map(l => ({
            ...l,
            user: profiles.find(p => p.id === l.user_id)
          }));
        setVerifyPaymentsList(verifyList);
      }

      const { data: refs } = await supabase
        .from('community_references')
        .select(`
          id, 
          created_at, 
          comments, 
          is_trustworthy,
          applicant:applicant_id(full_name),
          referrer:referrer_id(full_name)
        `)
        .order('created_at', { ascending: false })
        .limit(20);
      
      setDisputes(refs || []);

    } catch (err) {
      console.error("Error fetching admin data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleUpdateUserStatus = async (userId: string, newStatus: string) => {
    setActionLoading(userId);
    try {
      const loanStatus = newStatus === 'Solvente' ? 'PAID' : 'DEFAULTED';
      const { error } = await supabase
        .from('loans')
        .update({ status: loanStatus })
        .eq('user_id', userId)
        .in('status', ['APPROVED', 'PENDING', 'DEFAULTED']);
      
      if (error) throw error;
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const updateLoanSpecificStatus = async (loanId: string, status: string) => {
    setActionLoading(loanId);
    try {
      const { error } = await supabase
        .from('loans')
        .update({ status })
        .eq('id', loanId);
      if (error) throw error;
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const chartData = [
    { name: 'Activos', val: stats.active_loans, fill: '#3b82f6' },
    { name: 'Morosos', val: stats.defaulted_loans, fill: '#ef4444' },
    { name: 'Total', val: stats.total_loans, fill: '#1e293b' },
  ];

  if (loading && users.length === 0) return (
    <div className="flex flex-col items-center justify-center p-20 gap-4">
      <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
      <span className="text-[10px] font-black uppercase text-slate-400">Cargando Consola...</span>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-12">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 sm:mb-10 gap-6">
        <div>
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">Consola de Control</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">Administración centralizada de TrustLoan AI.</p>
        </div>
        
        <div className="flex bg-white p-1 rounded-xl sm:rounded-2xl border border-slate-200 shadow-sm overflow-x-auto w-full lg:w-auto">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: '📊' },
            { id: 'approvals', label: 'Nuevos', icon: '✨' },
            { id: 'active_loans', label: 'Activos', icon: '💸' },
            { id: 'verify_payments', label: 'Vouchers', icon: '💳' },
            { id: 'users', label: 'Usuarios', icon: '👥' },
            { id: 'disputes', label: 'Logs', icon: '📝' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 sm:px-6 py-2 rounded-lg sm:rounded-xl text-[10px] sm:text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === tab.id 
                ? 'bg-slate-900 text-white shadow-lg' 
                : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'dashboard' && (
        <div className="animate-fade-in space-y-8">
          <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {[
              { label: 'Total', value: stats.total_loans, color: 'text-blue-600', bg: 'bg-blue-50' },
              { label: 'Activos', value: stats.active_loans, color: 'text-green-600', bg: 'bg-green-50' },
              { label: 'Mora', value: stats.defaulted_loans, color: 'text-red-600', bg: 'bg-red-50' },
              { label: 'Capital', value: `$${stats.total_disbursed.toFixed(0)}`, color: 'text-slate-900', bg: 'bg-slate-100' },
            ].map((stat, i) => (
              <div key={i} className={`${stat.bg} p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/50 shadow-sm transition`}>
                <div className="text-[8px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 sm:mb-2">{stat.label}</div>
                <div className={`text-xl sm:text-3xl font-black ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
            <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200">
              <h3 className="text-sm sm:text-lg font-bold mb-6 sm:mb-8 flex items-center gap-2">
                <span className="w-1.5 sm:w-2 h-4 sm:h-6 bg-blue-600 rounded-full"></span>
                Estado de Cartera
              </h3>
              <div className="h-60 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 700}} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10}} />
                    <Tooltip cursor={{fill: '#f8fafc'}} />
                    <Bar dataKey="val" radius={[6, 6, 0, 0]} barSize={30}>
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-900 p-6 sm:p-8 rounded-3xl shadow-2xl text-white">
              <h3 className="text-sm sm:text-lg font-bold mb-4 sm:mb-6 text-center lg:text-left">Estado del Sistema</h3>
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between text-[10px] font-bold uppercase text-slate-500 mb-2">
                    <span>Recuperación</span>
                    <span>{stats.total_loans ? Math.round(((stats.total_loans - stats.defaulted_loans) / stats.total_loans) * 100) : 100}%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 sm:h-2 rounded-full overflow-hidden">
                    <div className="bg-green-500 h-full transition-all" style={{ width: `${stats.total_loans ? ((stats.total_loans - stats.defaulted_loans) / stats.total_loans) * 100 : 100}%` }}></div>
                  </div>
                </div>
                <button 
                  onClick={() => fetchAdminData()}
                  className="w-full bg-slate-800 py-3 sm:py-4 rounded-xl sm:rounded-2xl font-bold hover:bg-slate-700 transition border border-slate-700 text-[10px] uppercase tracking-widest"
                >
                  Refrescar Auditoría
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab !== 'dashboard' && (
        <div className="bg-white rounded-[1.5rem] sm:rounded-[2.5rem] shadow-xl border border-slate-100 overflow-hidden animate-fade-in">
          <div className="p-6 sm:p-8 border-b border-slate-50 bg-slate-50/30">
            <h3 className="text-base sm:text-xl font-bold text-slate-900 uppercase tracking-tight">
              {activeTab === 'users' && 'Usuarios Registrados'}
              {activeTab === 'approvals' && 'Solicitudes Nuevas'}
              {activeTab === 'active_loans' && 'Préstamos Desembolsados (Activos)'}
              {activeTab === 'verify_payments' && 'Verificación de Comprobantes'}
              {activeTab === 'disputes' && 'Logs de Comunidad'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[800px]">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-[8px] sm:text-[10px] text-slate-400 uppercase font-black tracking-widest">
                  <tr>
                    {activeTab === 'users' && (
                      <>
                        <th className="px-6 sm:px-8 py-4">Usuario</th>
                        <th className="px-6 sm:px-8 py-4">DUI</th>
                        <th className="px-6 sm:px-8 py-4">Confianza</th>
                        <th className="px-6 sm:px-8 py-4">Acción</th>
                      </>
                    )}
                    {activeTab === 'approvals' && (
                      <>
                        <th className="px-6 sm:px-8 py-4">Usuario</th>
                        <th className="px-6 sm:px-8 py-4">Monto</th>
                        <th className="px-6 sm:px-8 py-4">IA Score</th>
                        <th className="px-6 sm:px-8 py-4">Acción</th>
                      </>
                    )}
                    {activeTab === 'active_loans' && (
                      <>
                        <th className="px-6 sm:px-8 py-4">Usuario</th>
                        <th className="px-6 sm:px-8 py-4">Aprobación</th>
                        <th className="px-6 sm:px-8 py-4">Vencimiento</th>
                        <th className="px-6 sm:px-8 py-4">Acción</th>
                      </>
                    )}
                    {activeTab === 'verify_payments' && (
                      <>
                        <th className="px-6 sm:px-8 py-4">Usuario</th>
                        <th className="px-6 sm:px-8 py-4">Aprobado el</th>
                        <th className="px-6 sm:px-8 py-4">Deuda Total</th>
                        <th className="px-6 sm:px-8 py-4">Comprobante</th>
                        <th className="px-6 sm:px-8 py-4">Validación</th>
                      </>
                    )}
                    {activeTab === 'disputes' && (
                      <>
                        <th className="px-6 sm:px-8 py-4">Fecha</th>
                        <th className="px-6 sm:px-8 py-4">Referente</th>
                        <th className="px-6 sm:px-8 py-4">Solicitante</th>
                        <th className="px-6 sm:px-8 py-4">Estado</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {activeTab === 'users' && users.map(u => (
                    <tr key={u.id} className="text-xs sm:text-sm hover:bg-slate-50/50 transition">
                      <td className="px-6 sm:px-8 py-4 font-bold">{u.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500 font-mono">{u.dui}</td>
                      <td className="px-6 sm:px-8 py-4"><span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-[10px] font-black">{u.reliability_score}%</span></td>
                      <td className="px-6 sm:px-8 py-4">
                        <div className="flex items-center gap-2">
                          <button className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-[10px] font-black uppercase">Ver Perfil</button>
                          <button 
                            disabled={actionLoading === u.id}
                            onClick={() => handleSetTrustworthy(u.id)}
                            className="px-2 py-1 bg-green-600 text-white rounded text-[10px] font-black uppercase hover:bg-green-700 transition shadow-sm active:scale-95"
                          >
                            Hacer Confiable
                          </button>
                          <button 
                            disabled={actionLoading === u.id}
                            onClick={() => handleToggleHide(u.id, u.is_hidden)}
                            className={`px-2 py-1 rounded text-[10px] font-black uppercase transition ${
                              u.is_hidden ? 'bg-orange-600 text-white shadow-md' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {u.is_hidden ? 'Mostrar Mapa' : 'Ocultar Mapa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {activeTab === 'approvals' && approvedLoans.map(loan => (
                    <tr key={loan.id} className="text-xs sm:text-sm hover:bg-slate-50/50 transition">
                      <td className="px-6 sm:px-8 py-4 font-bold">{loan.user?.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500">$25.00</td>
                      <td className="px-6 sm:px-8 py-4 font-black text-blue-600">{loan.analysis_score}% Honestidad</td>
                      <td className="px-6 sm:px-8 py-4">
                        <button 
                          onClick={() => updateLoanSpecificStatus(loan.id, 'APPROVED')}
                          className="px-4 py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase shadow-lg shadow-blue-100"
                        >Desembolsar</button>
                      </td>
                    </tr>
                  ))}
                  {activeTab === 'active_loans' && activeLoansList.map(loan => (
                    <tr key={loan.id} className="text-xs sm:text-sm hover:bg-slate-50/50 transition">
                      <td className="px-6 sm:px-8 py-4">
                        <div className="font-bold">{loan.user?.full_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{loan.user?.dui}</div>
                      </td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500 font-medium">{new Date(loan.created_at).toLocaleDateString()}</td>
                      <td className="px-6 sm:px-8 py-4">
                        <span className={`font-black ${new Date(loan.due_date) < new Date() ? 'text-red-600' : 'text-slate-900'}`}>
                          {new Date(loan.due_date).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-6 sm:px-8 py-4">
                        <button 
                          onClick={() => handleSendReminder(loan)}
                          className="px-3 py-2 bg-slate-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition"
                        >🔔 Recordar</button>
                      </td>
                    </tr>
                  ))}
                  {activeTab === 'verify_payments' && verifyPaymentsList.map(loan => (
                    <tr key={loan.id} className="text-xs sm:text-sm hover:bg-slate-50/50 transition">
                      <td className="px-6 sm:px-8 py-4 font-bold">{loan.user?.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500">{new Date(loan.created_at).toLocaleDateString()}</td>
                      <td className="px-6 sm:px-8 py-4 font-black text-slate-900">${calculateTotalDue(loan).toFixed(2)}</td>
                      <td className="px-6 sm:px-8 py-4">
                        {loan.payment_voucher_url ? (
                          <a href={loan.payment_voucher_url} target="_blank" rel="noreferrer" className="block w-12 h-12 rounded-lg border border-slate-200 overflow-hidden hover:scale-110 transition">
                            <img src={loan.payment_voucher_url} className="w-full h-full object-cover" alt="Voucher" />
                          </a>
                        ) : 'Sin Voucher'}
                      </td>
                      <td className="px-6 sm:px-8 py-4 flex items-center gap-2">
                        <button 
                          onClick={() => handleConfirmPayment(loan.id)}
                          className="px-3 py-2 bg-green-500 text-white rounded-xl text-[10px] font-black uppercase"
                        >Confirmar</button>
                        <button 
                          onClick={() => handleReportInconsistency(loan)}
                          className="px-3 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl text-[10px] font-black uppercase"
                        >Reportar</button>
                      </td>
                    </tr>
                  ))}
                  {activeTab === 'disputes' && disputes.map(log => (
                    <tr key={log.id} className="text-xs sm:text-sm hover:bg-slate-50/50 transition">
                      <td className="px-6 sm:px-8 py-4 text-slate-400 font-mono text-[10px]">{new Date(log.created_at).toLocaleString()}</td>
                      <td className="px-6 sm:px-8 py-4 font-bold">{log.referrer?.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 font-bold">{log.applicant?.full_name}</td>
                      <td className="px-6 sm:px-8 py-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${log.is_trustworthy ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {log.is_trustworthy ? 'Respaldado' : 'Rechazado'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {((activeTab === 'approvals' && approvedLoans.length === 0) || 
                (activeTab === 'verify_payments' && verifyPaymentsList.length === 0) ||
                (activeTab === 'active_loans' && activeLoansList.length === 0)) && (
                <div className="py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                  No hay procesos pendientes en esta sección.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
