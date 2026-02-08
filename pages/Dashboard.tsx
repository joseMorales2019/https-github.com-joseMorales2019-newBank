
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

const Dashboard: React.FC<{ user: any }> = ({ user }) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  useEffect(() => {
    const fetchTrustNetwork = async () => {
      setLoadingMap(true);
      try {
        // Obtener perfiles incluyendo el estado de visibilidad
        const { data: profiles } = await supabase.from('profiles').select('id, full_name, profile_image_url, is_hidden');
        // Obtener préstamos para determinar morosidad
        const { data: loans } = await supabase.from('loans').select('user_id, status');
        // Obtener referencias para las conexiones
        const { data: references } = await supabase.from('community_references').select('applicant_id, referrer_id');

        if (profiles) {
          // Filtrar usuarios ocultos del mapa
          const visibleProfiles = profiles.filter(p => !p.is_hidden);
          
          const defaulterIds = new Set(
            loans?.filter(l => l.status === 'DEFAULTED').map(l => l.user_id) || []
          );

          // Generar posiciones semi-aleatorias para el mapa basado solo en perfiles visibles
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

          // Solo crear aristas entre nodos que son visibles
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
  }, []);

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
    </div>
  );
};

export default Dashboard;
