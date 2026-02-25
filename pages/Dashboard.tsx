import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabase';

interface Node {
  id: string;
  name: string;
  image: string | null;
  score: number;
  isDefaulter: boolean;
  isVerified: boolean;
  x: number;
  y: number;
}

interface Edge {
  source: string;
  target: string;
}

interface Comment {
  id: string;
  author_name: string;
  content: string;
  reply_content: string | null;
  created_at: string;
}

const Dashboard: React.FC<{ user: any }> = ({ user }) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [isPosting, setIsPosting] = useState(false);

  useEffect(() => {
    const fetchTrustNetwork = async () => {
      setLoadingMap(true);
      try {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name, profile_image_url, is_hidden, reliability_score, is_verified');
        const { data: loans } = await supabase.from('loans').select('user_id, status');
        const { data: references } = await supabase.from('community_references').select('applicant_id, referrer_id');

        if (profiles) {
          const visibleProfiles = profiles.filter(p => !p.is_hidden);
          const defaulterIds = new Set(loans?.filter(l => l.status === 'DEFAULTED').map(l => l.user_id) || []);

          const newNodes: Node[] = visibleProfiles.map((p, i) => {
            const angle = (i / visibleProfiles.length) * 2 * Math.PI;
            const radius = 180 + Math.random() * 40;
            return {
              id: p.id,
              name: p.full_name.split(' ')[0],
              image: p.profile_image_url,
              score: p.reliability_score || 0,
              isDefaulter: defaulterIds.has(p.id),
              isVerified: p.is_verified || false,
              x: 400 + radius * Math.cos(angle),
              y: 300 + radius * Math.sin(angle)
            };
          });

          const newEdges: Edge[] = (references || [])
            .filter(r => newNodes.find(n => n.id === r.applicant_id) && newNodes.find(n => n.id === r.referrer_id))
            .map(r => ({ source: r.applicant_id, target: r.referrer_id }));

          setNodes(newNodes);
          setEdges(newEdges);
        }
      } catch (err) { console.error(err); }
      finally { setLoadingMap(false); }
    };
    fetchTrustNetwork(); fetchComments();
  }, []);

  const fetchComments = async () => {
    const { data } = await supabase.from('dashboard_comments').select('*').order('created_at', { ascending: false });
    if (data) setComments(data);
  };

  const handleGiftPoints = async (targetId: string, type: 'up' | 'down') => {
    if (!user) return alert("Inicia sesión para regalar puntos de confianza");
    if (user.id === targetId) return alert("No puedes votar por ti mismo");

    try {
      // 1. Verificar ahorros activos del usuario actual
      const { data: savings } = await supabase
        .from('savings')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'ACTIVE')
        .gt('amount', 0)
        .order('amount', { ascending: false });

      if (!savings || savings.length === 0 || savings[0].amount < 1) {
        alert("Necesitas al menos $1 en tus ahorros activos para regalar puntos de confianza.");
        return;
      }

      const sourceSaving = savings[0];
      const pointsToMove = 1; // 1 punto equivale a $1 de ahorro
      const effect = type === 'up' ? pointsToMove : -pointsToMove;

      // 2. Descontar $1 de los ahorros del donante
      const { error: saveErr } = await supabase
        .from('savings')
        .update({ amount: sourceSaving.amount - pointsToMove })
        .eq('id', sourceSaving.id);

      if (saveErr) throw saveErr;

      // 3. Obtener score actual del receptor y actualizarlo
      const { data: targetProfile } = await supabase
        .from('profiles')
        .select('reliability_score')
        .eq('id', targetId)
        .single();

      const newScore = Math.max(0, Math.min(300, (targetProfile?.reliability_score || 0) + effect));
      
      const { error: profileErr } = await supabase
        .from('profiles')
        .update({ reliability_score: newScore })
        .eq('id', targetId);

      if (profileErr) throw profileErr;

      // 4. Actualizar estado local para feedback inmediato
      setNodes(prev => prev.map(n => n.id === targetId ? { ...n, score: newScore } : n));
      
    } catch (err) {
      console.error("Error regalando puntos:", err);
      alert("Hubo un error al procesar el regalo de puntos.");
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault(); if (!newComment.trim()) return;
    setIsPosting(true);
    try {
      const { error } = await supabase.from('dashboard_comments').insert({
        author_name: user ? user.full_name : visitorName,
        content: newComment
      });
      if (error) throw error;
      setNewComment(''); if (!user) setVisitorName(''); fetchComments();
    } catch (err) { console.error(err); }
    finally { setIsPosting(false); }
  };

  const isNodeVisible = (nodeId: string) => {
    if (!focusedNodeId) return true;
    if (focusedNodeId === nodeId) return true;
    return edges.some(e => (e.source === focusedNodeId && e.target === nodeId) || (e.target === focusedNodeId && e.source === nodeId));
  };

  const isEdgeVisible = (edge: Edge) => {
    if (!focusedNodeId) return true;
    return edge.source === focusedNodeId || edge.target === focusedNodeId;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 pb-32">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center mb-16 sm:mb-24">
        <div className="text-center lg:text-left">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 leading-tight mb-4 sm:mb-6">
            Confianza 3.0 <br className="hidden sm:block"/>
            <span className="text-blue-600">Finanzas Comunitarias con IA</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 mb-6 sm:mb-8">Algoritmo de confianza radical. Score de 0 a 300 pts. Tu comportamiento define tu libertad financiera.</p>
          <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
            {user ? <Link to="/apply" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl shadow-blue-100 transition">Solicitar $25</Link> : <Link to="/register" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl transition">Registrarme</Link>}
          </div>
        </div>
        <div className="relative mt-8 lg:mt-0">
          <img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1974&auto=format&fit=crop" className="rounded-3xl shadow-2xl border-4 border-white object-cover h-[250px] sm:h-[450px] w-full" alt="Hero" />
        </div>
      </div>

      <div className="mt-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2 uppercase tracking-tighter">Red Global de Confianza</h2>
          <p className="text-sm text-slate-500 max-w-2xl mx-auto">Visualiza los scores dinámicos de la comunidad. Escala de 0 a 300 puntos.</p>
          <p className="text-[10px] font-black text-blue-600 uppercase mt-4 max-w-2xl mx-auto tracking-widest">por cada dolar ahorrado puedes regalar un punto de score de confianza a tus amigos y conocidos seleccionando las flechitas que estan en su indicador</p>
          
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider max-w-4xl mx-auto">
            <div className="flex items-center gap-2 px-4 py-3 bg-blue-50 text-blue-700 rounded-2xl border border-blue-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
              <span className="text-left">Mínimo para solicitar préstamo: ≥ 100 puntos (sin penalizaciones activas que lo bloqueen)</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-3 bg-green-50 text-green-700 rounded-2xl border border-green-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0"></span>
              <span className="text-left">Recomendado para aprobación fácil: ≥ 150 puntos (mejores términos)</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-700 rounded-2xl border border-red-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"></span>
              <span className="text-left">Bloqueado por completo: &lt; 100 puntos (o con penalizaciones específicas como devoluciones o reportes negativos)</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-[2rem] sm:rounded-[3rem] shadow-2xl border overflow-hidden relative min-h-[400px] sm:min-h-[600px] flex items-center justify-center">
          {loadingMap ? <div className="animate-pulse font-black uppercase opacity-30">Cargando Red...</div> : (
            <div className="w-full h-full p-4 flex items-center justify-center">
              <svg viewBox="0 0 800 600" className="w-full h-auto max-w-full" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  {nodes.map(node => (
                    <pattern key={`p-${node.id}`} id={`img-${node.id}`} patternUnits="objectBoundingBox" width="1" height="1">
                      <image href={node.image || `https://ui-avatars.com/api/?name=${node.name}`} x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" style={{ filter: 'blur(4px)' }} />
                    </pattern>
                  ))}
                </defs>
                {edges.map((edge, i) => {
                  const s = nodes.find(n => n.id === edge.source); const t = nodes.find(n => n.id === edge.target);
                  if (!s || !t) return null;
                  return <line key={i} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke={isEdgeVisible(edge) ? "#3b82f6" : "#e2e8f0"} strokeWidth={isEdgeVisible(edge) ? "2" : "0.5"} style={{ opacity: isEdgeVisible(edge) ? 0.8 : 0.1 }} />;
                })}
                {nodes.map(node => (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`} className="cursor-pointer" onMouseDown={() => setFocusedNodeId(node.id)} onMouseUp={() => setFocusedNodeId(null)} style={{ opacity: isNodeVisible(node.id) ? 1 : 0.05 }}>
                    <circle r="30" fill={`url(#img-${node.id})`} stroke={node.isDefaulter ? '#ef4444' : '#0ea5e9'} strokeWidth="4" />
                    
                    {/* Insignia de Verificación */}
                    {node.isVerified && (
                      <g transform="translate(20, -20)">
                        <circle r="10" fill="#3b82f6" stroke="white" strokeWidth="2" />
                        <path d="M-4 0 L-1 3 L4 -2" fill="none" stroke="white" strokeWidth="2" transform="translate(0, 0)" />
                      </g>
                    )}

                    <rect x="-35" y="35" width="70" height="20" rx="5" fill="white" className="shadow" />
                    <text y="48" textAnchor="middle" className="text-[10px] font-black uppercase">{node.name}</text>
                    <text y="62" textAnchor="middle" className="text-[8px] font-black fill-blue-600">{node.score} pts</text>

                    {/* Botones estilo Reddit para regalar puntos (Up/Down) */}
                    <g 
                      transform="translate(-50, -10) scale(1.2)" 
                      className="cursor-pointer group"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); handleGiftPoints(node.id, 'up'); }}
                    >
                      <path 
                        d="M7 14 L12 9 L17 14 H14 V20 H10 V14 H7 Z" 
                        fill="#ff4500" 
                        className="transition-transform group-hover:scale-110" 
                      />
                    </g>
                    <g 
                      transform="translate(25, -10) scale(1.2)" 
                      className="cursor-pointer group"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); handleGiftPoints(node.id, 'down'); }}
                    >
                      <path 
                        d="M7 10 L12 15 L17 10 H14 V4 H10 V10 H7 Z" 
                        fill="#7193ff" 
                        className="transition-transform group-hover:scale-110" 
                      />
                    </g>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className="mt-24 max-w-4xl mx-auto">
        <h2 className="text-3xl font-black text-center mb-12 uppercase tracking-tighter">Muro de Testimonios</h2>
        <form onSubmit={handlePostComment} className="bg-white p-8 rounded-[2rem] shadow-xl border mb-12 flex flex-col gap-4">
          {!user && <input type="text" placeholder="Tu Nombre" className="px-5 py-4 rounded-xl border outline-none font-bold" value={visitorName} onChange={e => setVisitorName(e.target.value)} />}
          <textarea className="px-5 py-4 rounded-2xl border outline-none min-h-[120px]" placeholder="¿Cómo ha sido tu experiencia con NewBank AI?" value={newComment} onChange={e => setNewComment(e.target.value)} />
          <button type="submit" disabled={isPosting} className="bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-xs">{isPosting ? 'Enviando...' : 'Publicar Testimonio'}</button>
        </form>
        <div className="space-y-8">
          {comments.map(c => (
            <div key={c.id} className="bg-white p-8 rounded-[2.5rem] border shadow-sm">
              <div className="flex justify-between items-start mb-4">
                <div className="font-black uppercase text-sm">{c.author_name}</div>
                <div className="text-[9px] font-black opacity-30 uppercase">{new Date(c.created_at).toLocaleDateString()}</div>
              </div>
              <p className="text-slate-600 text-sm font-medium leading-relaxed">{c.content}</p>
            </div>
          ))}
        </div>
      </div>
      <WelcomeOverlay />
    </div>
  );
};

const WelcomeOverlay: React.FC = () => {
  const [step, setStep] = useState(0); // 0: hidden, 1-4: steps, 5: final button
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isFirstPayment = params.get('first_payment') === 'true';
    const hasShown = localStorage.getItem('primerPagoBienvenidaShown');

    if (isFirstPayment && !hasShown) {
      setVisible(true);
      localStorage.setItem('primerPagoBienvenidaShown', 'true');
      runSequence();
    }
  }, []);

  const runSequence = async () => {
    // Step 1
    setStep(1);
    await new Promise(r => setTimeout(r, 5000));

    // Step 2
    setStep(2);
    await new Promise(r => setTimeout(r, 5000));

    // Step 3
    setStep(3);
    await new Promise(r => setTimeout(r, 5000));

    // Step 4
    setStep(4);
    await new Promise(r => setTimeout(r, 6000));

    // Step 5 (Button)
    setStep(5);
    
    // Auto-click after delay
    setTimeout(() => {
      handleCloseAndRedirect();
    }, 3000);
  };

  const handleCloseAndRedirect = () => {
    setVisible(false);
    // Find and click "Registrarme"
    const links = Array.from(document.querySelectorAll('a'));
    const registerLink = links.find(el => el.textContent?.includes('Registrarme'));
    if (registerLink) {
      (registerLink as HTMLElement).click();
    } else {
      // Fallback if not found (e.g. user is logged in)
      console.log("Button 'Registrarme' not found or user already logged in.");
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900/95 backdrop-blur-xl flex items-center justify-center overflow-hidden text-white font-sans">
      <style>{`
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-20px); } }
        @keyframes shine { 0% { background-position: 200% center; } 100% { background-position: -200% center; } }
        @keyframes pulse-glow { 0%, 100% { box-shadow: 0 0 20px rgba(0,255,255,0.5); } 50% { box-shadow: 0 0 50px rgba(0,255,255,0.8); } }
        @keyframes slide-up { from { opacity: 0; transform: translateY(50px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes confetti { 0% { transform: translateY(0) rotate(0); opacity: 1; } 100% { transform: translateY(100vh) rotate(720deg); opacity: 0; } }
        .animate-float { animation: float 3s ease-in-out infinite; }
        .animate-slide-up { animation: slide-up 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .text-shine { background: linear-gradient(to right, #fff 20%, #00ffff 40%, #00ffff 60%, #fff 80%); background-size: 200% auto; -webkit-background-clip: text; -webkit-text-fill-color: transparent; animation: shine 3s linear infinite; }
        .card-glow { box-shadow: 0 0 40px rgba(0,255,255,0.3); border: 2px solid rgba(0,255,255,0.5); background: rgba(255,255,255,0.1); backdrop-filter: blur(10px); }
      `}</style>

      {/* Background Particles */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(20)].map((_, i) => (
          <div key={i} className="absolute w-2 h-2 bg-cyan-400 rounded-full opacity-50" style={{
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            animation: `float ${2 + Math.random() * 3}s infinite`,
            animationDelay: `${Math.random() * 2}s`
          }} />
        ))}
      </div>

      <div className="relative z-10 max-w-2xl w-full p-8 text-center">
        
        {/* STEP 1 */}
        {step === 1 && (
          <div className="animate-slide-up">
            <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tighter mb-4 text-shine">¡Bienvenido! <br/> Gracias por tu primer pago 🎉</h1>
            <p className="text-xl md:text-2xl font-bold text-cyan-200 mb-8 uppercase tracking-widest">Hemos desbloqueado para ti</p>
            
            <div className="card-glow rounded-[2rem] p-8 md:p-12 transform transition-all hover:scale-105 animate-float">
              <div className="text-6xl mb-4">💎</div>
              <div className="text-8xl font-black text-white mb-2 drop-shadow-[0_0_15px_rgba(255,255,255,0.8)]">100</div>
              <div className="text-3xl font-black text-cyan-300 uppercase mb-2">Préstamo de $25</div>
              <div className="text-xl font-bold text-slate-300 uppercase tracking-widest">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="animate-slide-up">
            <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tighter mb-4 text-white">Pero eso no es todo...</h1>
            <p className="text-xl md:text-2xl font-bold text-cyan-200 mb-8 uppercase tracking-widest">Desbloqueamos para ti</p>
            
            <div className="card-glow rounded-[2rem] p-8 md:p-12 transform transition-all hover:scale-105 animate-float border-cyan-400/50 shadow-[0_0_60px_rgba(0,255,255,0.4)]">
              <div className="text-7xl mb-4">💎💎</div>
              <div className="text-8xl font-black text-white mb-2 drop-shadow-[0_0_20px_rgba(0,255,255,0.8)]">200</div>
              <div className="text-4xl font-black text-cyan-300 uppercase mb-2">Préstamo de $50</div>
              <div className="text-xl font-bold text-slate-300 uppercase tracking-widest">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="animate-slide-up">
            <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tighter mb-4 text-shine">¡Andas de suerte!</h1>
            <p className="text-xl md:text-2xl font-bold text-yellow-300 mb-8 uppercase tracking-widest">Se ha desbloqueado para ti</p>
            
            <div className="card-glow rounded-[2rem] p-8 md:p-12 transform transition-all hover:scale-105 animate-float border-yellow-400/50 shadow-[0_0_80px_rgba(255,215,0,0.5)]">
              <div className="text-8xl mb-4 animate-pulse">💎✨</div>
              <div className="text-9xl font-black text-white mb-2 drop-shadow-[0_0_30px_rgba(255,215,0,0.8)]">300</div>
              <div className="text-5xl font-black text-yellow-300 uppercase mb-2">Préstamo de $75</div>
              <div className="text-2xl font-bold text-slate-300 uppercase tracking-widest">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 4 & 5 */}
        {(step === 4 || step === 5) && (
          <div className="animate-slide-up">
            <div className="text-8xl mb-6 animate-bounce">🎁</div>
            <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tighter mb-6 text-shine">¡Espera! Hay un regalo más</h1>
            
            <div className="bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-[3rem] p-8 md:p-12 border-2 border-yellow-400/50 shadow-[0_0_100px_rgba(255,215,0,0.3)] backdrop-blur-xl">
              <p className="text-2xl md:text-4xl font-black text-white mb-4 uppercase leading-tight">
                Te regalamos <span className="text-yellow-300">disminución de intereses</span> en tus próximos préstamos
              </p>
              <p className="text-lg md:text-xl font-bold text-slate-300 uppercase tracking-widest">
                ¡Aprovecha esta ventaja exclusiva ahora!
              </p>
            </div>

            {step === 5 && (
              <button 
                onClick={handleCloseAndRedirect}
                className="mt-12 bg-white text-slate-900 px-12 py-6 rounded-full text-xl font-black uppercase tracking-widest hover:scale-110 transition-transform shadow-[0_0_40px_rgba(255,255,255,0.5)] animate-pulse"
              >
                ¡Entendido! Continuar
              </button>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default Dashboard;