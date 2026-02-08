
import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { supabase } from '../supabase';

const Admin: React.FC<{ user: any }> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'users' | 'disputes' | 'approvals'>('dashboard');
  const [stats, setStats] = useState({
    total_loans: 0,
    active_loans: 0,
    defaulted_loans: 0,
    total_disbursed: 0
  });
  const [users, setUsers] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [approvedLoans, setApprovedLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<Record<string, string>>({});

  const base64ToBlob = (base64: string, contentType: string) => {
    const byteCharacters = atob(base64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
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
      const { data: allLoans } = await supabase.from('loans').select('id, user_id, status, analysis_score, created_at');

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
          .filter(l => (l.status === 'APPROVED' || l.status === 'PENDING'))
          .map(l => ({
            ...l,
            user: profiles.find(p => p.id === l.user_id)
          }))
          .filter(l => l.user && (l.analysis_score || 0) >= 50);
        setApprovedLoans(toApprove);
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
        .eq('id', userId)
        .in('status', ['APPROVED', 'PENDING', 'DEFAULTED']);
      
      if (error) throw error;
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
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

  const handleVoucherUpload = async (loanId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const webpData = await convertToWebP(file);
        setVouchers(prev => ({ ...prev, [loanId]: webpData }));
        const blob = base64ToBlob(webpData, 'image/webp');
        const fileName = `${loanId}_aprobado.webp`;
        await supabase.storage.from('newBankImagesPrestamoAprobado').upload(fileName, blob, { upsert: true });
        const publicUrl = supabase.storage.from('newBankImagesPrestamoAprobado').getPublicUrl(fileName).data.publicUrl;
        await supabase.from('loans').update({ approved_voucher_url: publicUrl }).eq('id', loanId);
      } catch (err) {
        console.error("Error upload:", err);
      }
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
            { id: 'users', label: 'Usuarios', icon: '👥' },
            { id: 'approvals', label: 'Aprobaciones', icon: '✅' },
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
            <h3 className="text-base sm:text-xl font-bold text-slate-900 uppercase tracking-tight">Gestión Activa</h3>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              {/* Contenido condicional de las tablas según la pestaña, pero asegurando el scroll horizontal */}
              <table className="w-full text-left">
                {/* Cabeceras compartidas o dinámicas */}
                <thead className="bg-slate-50 text-[8px] sm:text-[10px] text-slate-400 uppercase font-black tracking-widest">
                  <tr>
                    <th className="px-6 sm:px-8 py-4">Usuario / Ref</th>
                    <th className="px-6 sm:px-8 py-4">Dato Clave</th>
                    <th className="px-6 sm:px-8 py-4">Estado / Score</th>
                    <th className="px-6 sm:px-8 py-4">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {/* Simplificación para el espacio: se itera sobre los datos activos */}
                  {activeTab === 'users' && users.map(u => (
                    <tr key={u.id} className="text-xs sm:text-sm">
                      <td className="px-6 sm:px-8 py-4 font-bold">{u.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500 font-mono">{u.dui}</td>
                      <td className="px-6 sm:px-8 py-4"><span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-[10px]">{u.reliability_score}%</span></td>
                      <td className="px-6 sm:px-8 py-4">
                        <button 
                          onClick={() => handleUpdateUserStatus(u.id, 'Solvente')}
                          className="px-2 py-1 bg-green-50 text-green-600 rounded text-[10px] font-black"
                        >OK</button>
                      </td>
                    </tr>
                  ))}
                  {activeTab === 'approvals' && approvedLoans.map(loan => (
                    <tr key={loan.id} className="text-xs sm:text-sm">
                      <td className="px-6 sm:px-8 py-4 font-bold">{loan.user?.full_name}</td>
                      <td className="px-6 sm:px-8 py-4 text-slate-500">Solicitud $25</td>
                      <td className="px-6 sm:px-8 py-4 font-black text-blue-600">{loan.analysis_score}% IA</td>
                      <td className="px-6 sm:px-8 py-4">
                        <button 
                          onClick={() => updateLoanSpecificStatus(loan.id, 'APPROVED')}
                          className="px-2 py-1 bg-blue-600 text-white rounded text-[10px] font-black"
                        >Aprobar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
