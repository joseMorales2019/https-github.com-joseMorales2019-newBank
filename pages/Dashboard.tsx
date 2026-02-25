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
            <Link to="/morosos" className="bg-white text-slate-700 border border-slate-200 px-8 py-4 rounded-xl font-black uppercase text-xs hover:bg-slate-50 transition">Morosos</Link>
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
                      <image href={node.image || `https://ui-avatars.com/api/?name=${node.name}`} x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" />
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
    </div>
  );
};

export default Dashboard;