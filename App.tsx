
import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import Dashboard from './pages/Dashboard';
import PublicDefaulters from './pages/PublicDefaulters';
import LoanApplication from './pages/LoanApplication';
import Payments from './pages/Payments';
import Admin from './pages/Admin';
import Register from './pages/Register';
import CommunityActivity from './pages/CommunityActivity';
import Profile from './pages/Profile';

const SmartSlideMenu: React.FC<{ user: any; onSignOut: () => void }> = ({ user, onSignOut }) => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setIsOpen(false);
  }, [location]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  }, [isOpen]);

  const navLinks = [
    { to: "/", label: "Inicio", icon: "🏠" },
    { to: "/morosos", label: "Lista pública", icon: "📋" },
    ...(user ? [
      { to: "/comunidad", label: "Validaciones", icon: "🤝" },
      { to: "/apply", label: "Pedido", icon: "💸" },
      { to: "/payments", label: "Mis Pagos", icon: "💳" },
      { to: "/profile", label: "Mi Perfil", icon: "👤" },
      ...(user.is_admin ? [{ to: "/admin", label: "Admin", icon: "⚙️" }] : [])
    ] : [])
  ];

  return (
    <>
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-40 h-16 flex items-center px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between w-full max-w-7xl mx-auto items-center">
          <Link to="/" className="flex items-center space-x-2 flex-shrink-0">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-lg">P</span>
            </div>
            <span className="text-lg sm:text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600">
              Préstamo fiduciario
            </span>
          </Link>

          <div className="hidden md:flex items-center space-x-1 lg:space-x-4">
            <Link to="/" className={`px-3 py-2 rounded-xl text-xs lg:text-sm font-bold transition-all ${location.pathname === '/' ? 'text-blue-600 bg-blue-50' : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50'}`}>Inicio</Link>
            <Link to="/morosos" className={`px-3 py-2 rounded-xl text-xs lg:text-sm font-bold transition-all ${location.pathname === '/morosos' ? 'text-blue-600 bg-blue-50' : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50'}`}>Lista pública</Link>
            
            {user && navLinks.slice(2).map((link) => (
              <Link 
                key={link.to} 
                to={link.to}
                className={`px-3 py-2 rounded-xl text-xs lg:text-sm font-bold transition-all ${
                  location.pathname === link.to 
                  ? 'text-blue-600 bg-blue-50' 
                  : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50'
                }`}
              >
                {link.label}
              </Link>
            ))}
            
            <div className="h-6 w-px bg-slate-200 mx-2 lg:mx-4"></div>
            
            {user ? (
              <div className="flex items-center space-x-3 lg:space-x-4 pl-2">
                <Link to="/profile" className="flex items-center space-x-2 group">
                  <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center font-bold text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all overflow-hidden">
                    {user.profile_image_url ? (
                      <img src={user.profile_image_url} alt="P" className="w-full h-full object-cover" />
                    ) : (
                      user.full_name[0]
                    )}
                  </div>
                  <span className="text-xs font-black text-slate-700 hidden lg:block truncate max-w-[100px]">{user.full_name.split(' ')[0]}</span>
                </Link>
                <button 
                  onClick={onSignOut}
                  className="bg-slate-900 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition shadow-md"
                >
                  Salir
                </button>
              </div>
            ) : (
              <Link 
                to="/register"
                className="bg-blue-600 text-white px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest shadow-lg shadow-blue-100 hover:bg-blue-700 transition"
              >
                Acceder
              </Link>
            )}
          </div>

          <button 
            onClick={() => setIsOpen(true)}
            className="md:hidden p-2 hover:bg-slate-100 rounded-xl transition-colors group"
            aria-label="Abrir menú"
          >
            <div className="space-y-1.5">
              <div className="w-6 h-0.5 bg-slate-600 group-hover:bg-blue-600 transition-all"></div>
              <div className="w-4 h-0.5 bg-slate-600 group-hover:bg-blue-600 transition-all ml-auto"></div>
              <div className="w-6 h-0.5 bg-slate-600 group-hover:bg-blue-600 transition-all"></div>
            </div>
          </button>
        </div>
      </nav>

      <div 
        className={`fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 transition-opacity duration-300 md:hidden ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsOpen(false)}
      ></div>

      <aside 
        className={`fixed top-0 right-0 h-full w-[280px] bg-white z-50 shadow-2xl transform transition-transform duration-300 ease-out flex flex-col md:hidden ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <div className="w-6 h-6 bg-blue-600 rounded flex items-center justify-center">
              <span className="text-white font-bold text-xs">P</span>
            </div>
            <span className="font-black text-slate-900 uppercase tracking-tighter">Préstamo fiduciario</span>
          </div>
          <button 
            onClick={() => setIsOpen(false)}
            className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-900 transition-all"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-grow overflow-y-auto p-4 space-y-2">
          {navLinks.map((link) => (
            <Link 
              key={link.to} 
              to={link.to}
              className={`flex items-center space-x-4 p-4 rounded-2xl transition-all font-bold text-sm ${
                location.pathname === link.to 
                ? 'bg-blue-50 text-blue-600 shadow-sm shadow-blue-100' 
                : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="text-xl">{link.icon}</span>
              <span>{link.label}</span>
            </Link>
          ))}
        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50/50">
          {user ? (
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center font-bold text-blue-600 overflow-hidden">
                  {user.profile_image_url ? (
                    <img src={user.profile_image_url} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    user.full_name[0]
                  )}
                </div>
                <div className="overflow-hidden">
                  <p className="font-bold text-slate-900 truncate text-sm">{user.full_name}</p>
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest truncate">{user.dui}</p>
                </div>
              </div>
              <button 
                onClick={onSignOut}
                className="w-full bg-slate-900 text-white py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-black transition shadow-lg"
              >
                Cerrar Sesión
              </button>
            </div>
          ) : (
            <Link 
              to="/register"
              className="block w-full bg-blue-600 text-white py-4 rounded-xl text-xs font-black uppercase tracking-widest text-center shadow-xl shadow-blue-100 hover:bg-blue-700 transition"
            >
              Acceder
            </Link>
          )}
        </div>
      </aside>
    </>
  );
};

const App: React.FC = () => {
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);

  useEffect(() => {
    const initApp = async () => {
      // Verificación de clave de API obligatoria para producción en AI Studio
      if (typeof window !== 'undefined' && (window as any).aistudio) {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        if (!hasKey) {
          setNeedsApiKey(true);
        }
      }

      const storedId = localStorage.getItem('trustloan_profile_id');
      if (storedId) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', storedId)
          .single();
        if (data) {
          setUserProfile(data);
        } else {
          localStorage.removeItem('trustloan_profile_id');
        }
      }
      setLoading(false);
    };
    initApp();
  }, []);

  const handleSignOut = () => {
    localStorage.removeItem('trustloan_profile_id');
    setUserProfile(null);
    window.location.href = '/';
  };

  const handleOpenKeySelector = async () => {
    if ((window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
      setNeedsApiKey(false);
    }
  };

  if (loading) return null;

  if (needsApiKey) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white p-8 sm:p-12 rounded-[2.5rem] shadow-2xl border border-slate-100 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17.001l-2 1a1 1 0 01-1.118-1.553L9.122 15h-.244a2 2 0 01-1.789-1.106l-1.447-2.894A2 2 0 016.142 9V7a2 2 0 012-2h.93a4 4 0 017.14 0h.93a2 2 0 012 2v2z" /></svg>
          </div>
          <h2 className="text-2xl font-black text-slate-900 mb-4 tracking-tighter uppercase">Clave de API Requerida</h2>
          <p className="text-slate-500 mb-10 text-sm leading-relaxed font-medium">
            Para garantizar la seguridad y el funcionamiento de la Inteligencia Artificial en producción, debes seleccionar una clave de API válida vinculada a un proyecto con facturación.
          </p>
          <button 
            onClick={handleOpenKeySelector}
            className="w-full bg-blue-600 text-white py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-100 hover:bg-blue-700 transition active:scale-[0.98]"
          >
            Configurar Clave Ahora
          </button>
          <div className="mt-8">
            <a 
              href="https://ai.google.dev/gemini-api/docs/billing" 
              target="_blank" 
              rel="noreferrer"
              className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-blue-600 transition underline"
            >
              Documentación sobre Facturación
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <HashRouter>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <SmartSlideMenu user={userProfile} onSignOut={handleSignOut} />
        <main className="flex-grow">
          <Routes>
            <Route path="/" element={<Dashboard user={userProfile} />} />
            <Route path="/morosos" element={<PublicDefaulters />} />
            <Route path="/register" element={<Register onRegistered={(p) => setUserProfile(p)} />} />
            <Route path="/comunidad" element={userProfile ? <CommunityActivity user={userProfile} /> : <Navigate to="/register" />} />
            <Route path="/apply" element={userProfile ? <LoanApplication user={userProfile} /> : <Navigate to="/register" />} />
            <Route path="/payments" element={userProfile ? <Payments user={userProfile} /> : <Navigate to="/register" />} />
            <Route path="/profile" element={userProfile ? <Profile user={userProfile} /> : <Navigate to="/register" />} />
            <Route path="/admin" element={userProfile?.is_admin ? <Admin user={userProfile} /> : <Navigate to="/" />} />
          </Routes>
        </main>
        <footer className="bg-white border-t border-slate-200 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto px-4 text-center text-slate-500 text-[10px] sm:text-sm">
            <p>© 2024 TrustLoan AI. Cumpliendo con la Ley de Protección de Datos de El Salvador.</p>
          </div>
        </footer>
      </div>
    </HashRouter>
  );
};

export default App;
