
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabase';

interface Node {
  id: string;
  name: string;
  image: string | null;
  isDefaulter: boolean;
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

  // Estados para el Muro de la Comunidad
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [isPosting, setIsPosting] = useState(false);

  useEffect(() => {
    const fetchTrustNetwork = async () => {
      setLoadingMap(true);
      try {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name, profile_image_url, is_hidden');
        const { data: loans } = await supabase.from('loans').select('user_id, status');
        const { data: references } = await supabase.from('community_references').select('applicant_id, referrer_id');

        if (profiles) {
          const visibleProfiles = profiles.filter(p => !p.is_hidden);
          const defaulterIds = new Set(
            loans?.filter(l => l.status === 'DEFAULTED').map(l => l.user_id) || []
          );

          const newNodes: Node[] = visibleProfiles.map((p, i) => {
            const angle = (i / visibleProfiles.length) * 2 * Math.PI;
            const radius = 180 + Math.random() * 40;
            return {
              id: p.id,
              name: p.full_name.split(' ')[0],
              image: p.profile_image_url,
              isDefaulter: defaulterIds.has(p.id),
              x: 400 + radius * Math.cos(angle),
              y: 300 + radius * Math.sin(angle)
            };
          });

          const newEdges: Edge[] = (references || [])
            .filter(r => newNodes.find(n => n.id === r.applicant_id) && newNodes.find(n => n.id === r.referrer_id))
            .map(r => ({
              source: r.applicant_id,
              target: r.referrer_id
            }));

          setNodes(newNodes);
          setEdges(newEdges);
        }
      } catch (err) {
        console.error("Error cargando mapa de confianza:", err);
      } finally {
        setLoadingMap(false);
      }
    };

    fetchTrustNetwork();
    fetchComments();
  }, []);

  const fetchComments = async () => {
    const { data } = await supabase
      .from('dashboard_comments')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setComments(data);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    if (!user && !visitorName.trim()) {
      alert("Por favor ingresa tu nombre para publicar el comentario.");
      return;
    }

    setIsPosting(true);
    const author = user ? user.full_name : visitorName;

    try {
      const { error } = await supabase.from('dashboard_comments').insert({
        author_name: author,
        content: newComment
      });

      if (error) throw error;
      setNewComment('');
      if (!user) setVisitorName('');
      fetchComments();
    } catch (err) {
      console.error(err);
      alert("Error al publicar. Verifica que hayas ejecutado el SQL de la tabla dashboard_comments.");
    } finally {
      setIsPosting(false);
    }
  };

  const handleDeleteComment = async (id: string) => {
    if (!confirm("¿Deseas eliminar este comentario de forma permanente?")) return;
    const { error } = await supabase.from('dashboard_comments').delete().eq('id', id);
    if (!error) fetchComments();
  };

  const handleReply = async (id: string) => {
    const text = replyText[id];
    if (!text?.trim()) return;

    const { error } = await supabase
      .from('dashboard_comments')
      .update({ reply_content: text })
      .eq('id', id);

    if (!error) {
      setReplyText(prev => ({ ...prev, [id]: '' }));
      fetchComments();
    }
  };

  const isNodeVisible = (nodeId: string) => {
    if (!focusedNodeId) return true;
    if (focusedNodeId === nodeId) return true;
    return edges.some(e => 
      (e.source === focusedNodeId && e.target === nodeId) || 
      (e.target === focusedNodeId && e.source === nodeId)
    );
  };

  const isEdgeVisible = (edge: Edge) => {
    if (!focusedNodeId) return true;
    return edge.source === focusedNodeId || edge.target === focusedNodeId;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Hero Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center mb-16 sm:mb-24">
        <div className="text-center lg:text-left">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 leading-tight mb-4 sm:mb-6">
            Micro-Préstamos Éticos <br className="hidden sm:block"/>
            <span className="text-blue-600">Impulsados por inteligencia artificial</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 mb-6 sm:mb-8 leading-relaxed">
            Obtén hasta $25 hoy mismo evaluando tu confiabilidad en minutos. 
            Validación biométrica, referencias comunitarias y transparencia radical.
          </p>
          
          <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
            {user ? (
              <Link to="/apply" className="bg-blue-600 text-white px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold hover:bg-blue-700 shadow-lg shadow-blue-200 transition text-center text-sm sm:text-base">
                Solicitar Préstamo
              </Link>
            ) : (
              <Link 
                to="/register"
                className="bg-blue-600 text-white px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold hover:bg-blue-700 shadow-lg shadow-blue-100 transition text-center text-sm sm:text-base"
              >
                Comenzar Registro
              </Link>
            )}
            <Link to="/morosos" className="bg-white text-slate-700 border border-slate-200 px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold hover:bg-slate-50 transition text-center text-sm sm:text-base">
              Ver Lista de Morosos
            </Link>
          </div>

          <div className="mt-8 sm:mt-12 grid grid-cols-1 xs:grid-cols-3 gap-4 sm:gap-6">
            <div className="p-3 sm:p-4 bg-white rounded-xl shadow-sm border border-slate-100 text-center">
              <div className="text-xl sm:text-2xl font-bold text-blue-600">$25</div>
              <div className="text-[10px] sm:text-sm text-slate-500 font-medium">Crédito Inicial</div>
            </div>
            <div className="p-3 sm:p-4 bg-white rounded-xl shadow-sm border border-slate-100 text-center">
              <div className="text-xl sm:text-2xl font-bold text-blue-600">Biométrico</div>
              <div className="text-[10px] sm:text-sm text-slate-500 font-medium">Análisis de IA</div>
            </div>
            <div className="p-3 sm:p-4 bg-white rounded-xl shadow-sm border border-slate-100 text-center">
              <div className="text-xl sm:text-2xl font-bold text-blue-600">Comunal</div>
              <div className="text-[10px] sm:text-sm text-slate-500 font-medium">Validación</div>
            </div>
          </div>
        </div>

        <div className="relative mt-8 lg:mt-0">
          <div className="absolute -inset-2 sm:-inset-4 bg-blue-100 rounded-3xl blur-2xl opacity-50 -z-10"></div>
          <img 
            src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1974&auto=format&fit=crop" 
            alt="Dashboard" 
            className="rounded-3xl shadow-2xl border-4 sm:border-8 border-white object-cover h-[250px] sm:h-[450px] w-full"
          />
        </div>
      </div>

      {/* Mapa Interactivo de Confianza Comunitaria */}
      <div className="mt-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2">Mapa de Confianza Comunitaria</h2>
          <p className="text-sm sm:text-base text-slate-500 max-w-2xl mx-auto">
            Visualiza en tiempo real la red de respaldo de nuestra comunidad. Selecciona un usuario para ver su red de confianza vinculada.
          </p>
        </div>

        <div className="bg-white rounded-[2rem] sm:rounded-[3rem] shadow-2xl border border-slate-100 overflow-hidden relative min-h-[400px] sm:min-h-[600px] flex items-center justify-center">
          {loadingMap ? (
            <div className="flex flex-col items-center gap-4">
              <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Generando Red Social...</span>
            </div>
          ) : (
            <div className="w-full h-full overflow-auto p-4 flex items-center justify-center">
              <svg 
                viewBox="0 0 800 600" 
                className="w-full h-auto min-w-[800px]"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
                    <feOffset dx="0" dy="2" result="offsetblur" />
                    <feComponentTransfer>
                      <feFuncA type="linear" slope="0.2" />
                    </feComponentTransfer>
                    <feMerge>
                      <feMergeNode />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  {nodes.map(node => (
                    <pattern 
                      key={`pattern-${node.id}`} 
                      id={`img-${node.id}`} 
                      patternUnits="objectBoundingBox" 
                      width="1" 
                      height="1"
                    >
                      <image 
                        href={node.image || `https://ui-avatars.com/api/?name=${node.name}&background=f1f5f9&color=64748b&bold=true`} 
                        x="0" 
                        y="0" 
                        width="60" 
                        height="60" 
                        preserveAspectRatio="xMidYMid slice"
                      />
                    </pattern>
                  ))}
                </defs>

                {/* Líneas de Conexión (Edges) */}
                {edges.map((edge, i) => {
                  const source = nodes.find(n => n.id === edge.source);
                  const target = nodes.find(n => n.id === edge.target);
                  if (!source || !target) return null;
                  const isVisible = isEdgeVisible(edge);
                  return (
                    <line 
                      key={`edge-${i}`}
                      x1={source.x} 
                      y1={source.y} 
                      x2={target.x} 
                      y2={target.y} 
                      stroke={isVisible ? "#3b82f6" : "#e2e8f0"} 
                      strokeWidth={isVisible ? "2.5" : "1"}
                      strokeDasharray={isVisible ? "" : "4 2"}
                      className="transition-all duration-500"
                      style={{ opacity: isVisible ? 1 : 0.05 }}
                    />
                  );
                })}

                {/* Usuarios (Nodes) */}
                {nodes.map(node => {
                  const isVisible = isNodeVisible(node.id);
                  const isFocused = focusedNodeId === node.id;

                  return (
                    <g 
                      key={node.id} 
                      transform={`translate(${node.x}, ${node.y})`} 
                      className={`cursor-pointer transition-all duration-500 ease-in-out ${isVisible ? 'opacity-100' : 'opacity-5 scale-75'}`}
                      onMouseDown={() => setFocusedNodeId(node.id)}
                      onMouseUp={() => setFocusedNodeId(null)}
                      onMouseLeave={() => setFocusedNodeId(null)}
                      onTouchStart={() => setFocusedNodeId(node.id)}
                      onTouchEnd={() => setFocusedNodeId(null)}
                    >
                      <circle 
                        r={isFocused ? "38" : "30"} 
                        fill={`url(#img-${node.id})`} 
                        stroke={node.isDefaulter ? '#ef4444' : '#0ea5e9'} 
                        strokeWidth={isFocused ? "6" : "4"}
                        filter="url(#shadow)"
                        className="transition-all duration-500"
                      />
                      <g className="transition-all duration-500" style={{ transform: isFocused ? 'translateY(15px)' : 'none' }}>
                        <rect 
                          x="-45" 
                          y="38" 
                          width="90" 
                          height="22" 
                          rx="6" 
                          fill="white" 
                          className="shadow-lg border border-slate-50"
                        />
                        <text 
                          y="53" 
                          textAnchor="middle" 
                          className="text-[12px] font-black fill-slate-800 uppercase tracking-tight"
                        >
                          {node.name}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
          
          {/* Leyenda del Mapa */}
          <div className="absolute bottom-6 right-6 bg-white/90 backdrop-blur-md p-4 rounded-2xl border border-slate-100 shadow-xl space-y-2 hidden sm:block">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full border-2 border-sky-500 bg-sky-100"></div>
              <span className="text-[10px] font-black text-slate-600 uppercase">Solvente</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full border-2 border-red-500 bg-red-100"></div>
              <span className="text-[10px] font-black text-slate-600 uppercase">Moroso</span>
            </div>
            <div className="h-px bg-slate-100 my-1"></div>
            <p className="text-[9px] font-bold text-slate-400 uppercase text-center italic">Presiona y mantén un usuario</p>
          </div>
        </div>
      </div>

      {/* Muro de la Comunidad - NUEVA SECCIÓN */}
      <div className="mt-24 max-w-4xl mx-auto pb-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-black text-slate-900 mb-2 uppercase tracking-tighter">Muro de la Comunidad</h2>
          <p className="text-slate-500 font-medium">Espacio abierto para testimonios, dudas y experiencias.</p>
        </div>

        {/* Formulario de Comentario */}
        <div className="bg-white p-8 rounded-[2rem] shadow-xl border border-slate-100 mb-12 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-2 h-full bg-blue-600"></div>
          <form onSubmit={handlePostComment} className="space-y-6">
            {!user && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Tu Nombre (Visitante)</label>
                <input 
                  type="text" 
                  className="w-full px-5 py-4 rounded-xl border border-slate-200 outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-sm"
                  placeholder="Ej: Juan Pérez"
                  value={visitorName}
                  onChange={e => setVisitorName(e.target.value)}
                />
              </div>
            )}
            {user && (
              <div className="flex items-center gap-2 px-1">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Publicando como {user.full_name}</span>
              </div>
            )}
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mensaje</label>
              <textarea 
                className="w-full px-5 py-4 rounded-2xl border border-slate-200 outline-none focus:ring-4 focus:ring-blue-100 transition-all font-medium text-sm min-h-[120px] resize-none"
                placeholder="¿Qué te gustaría compartir con la comunidad?"
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <button 
                type="submit"
                disabled={isPosting}
                className="bg-slate-900 text-white px-10 py-4 rounded-xl font-black uppercase tracking-widest text-xs shadow-xl hover:bg-black transition w-full sm:w-auto transform active:scale-95"
              >
                {isPosting ? 'Enviando...' : 'Publicar en el Muro'}
              </button>
            </div>
          </form>
        </div>

        {/* Lista de Comentarios */}
        <div className="space-y-8">
          {comments.map(comment => (
            <div key={comment.id} className="bg-white p-6 sm:p-8 rounded-[2.5rem] border border-slate-50 shadow-sm relative group animate-fade-in">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center font-black text-slate-400 text-sm shadow-inner">
                    {comment.author_name[0].toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 text-sm tracking-tight">{comment.author_name}</h4>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                      {new Date(comment.created_at).toLocaleDateString()} • {new Date(comment.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </p>
                  </div>
                </div>
                {user?.is_admin && (
                  <button 
                    onClick={() => handleDeleteComment(comment.id)}
                    className="p-2.5 text-red-300 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                    title="Eliminar permanentemente"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </div>
              <p className="text-slate-600 text-sm font-medium leading-relaxed mb-6 px-1">
                {comment.content}
              </p>

              {/* Respuesta del Administrador */}
              {comment.reply_content ? (
                <div className="bg-blue-600 p-6 rounded-[2rem] relative mt-4 shadow-lg shadow-blue-100">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[8px] font-black bg-white text-blue-600 px-2 py-0.5 rounded-md uppercase tracking-widest shadow-sm">Oficial</span>
                    <span className="text-xs font-bold text-white/90">Respuesta de TrustLoan AI</span>
                  </div>
                  <p className="text-white text-sm font-medium leading-relaxed">
                    {comment.reply_content}
                  </p>
                </div>
              ) : user?.is_admin && (
                <div className="mt-4 pt-6 border-t border-slate-50">
                  <div className="flex gap-2">
                    <input 
                      type="text"
                      className="flex-grow px-5 py-3 rounded-xl border border-slate-200 outline-none text-xs font-bold focus:ring-2 focus:ring-blue-400 transition-all"
                      placeholder="Escribe una respuesta oficial..."
                      value={replyText[comment.id] || ''}
                      onChange={e => setReplyText(prev => ({ ...prev, [comment.id]: e.target.value }))}
                    />
                    <button 
                      onClick={() => handleReply(comment.id)}
                      className="bg-blue-600 text-white px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md hover:bg-blue-700 transition transform active:scale-95"
                    >
                      Responder
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          
          {comments.length === 0 && (
            <div className="text-center py-20 bg-slate-50/50 rounded-[3rem] border-2 border-dashed border-slate-100">
              <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
                <span className="text-2xl opacity-40">💬</span>
              </div>
              <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">El muro está tranquilo por ahora</p>
              <p className="text-slate-300 text-xs mt-1">¡Sé el primero en compartir tu opinión!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
