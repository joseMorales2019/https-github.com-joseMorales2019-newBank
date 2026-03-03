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

const startupPhases = [
  {
    title: "Fase 0: Ideación y Preparación",
    time: "Meses 0–3",
    icon: "💡",
    color: "from-amber-400 to-orange-500",
    shadow: "shadow-orange-200",
    items: [
      {
        subtitle: "Identifica un problema real y doloroso (no una solución primero).",
        desc: "Observa dolores en tu vida, trabajo o mercado. Pregúntate: ¿Hay gente dispuesta a pagar por resolverlo?"
      },
      {
        subtitle: "Define tu idea de negocio escalable (idealmente 0→1 o 10× mejor).",
        desc: "Describe: problema → solución → propuesta de valor única → tamaño de mercado (TAM/SAM/SOM)."
      },
      {
        subtitle: "Investigación de mercado inicial y validación rápida (lo más importante).",
        desc: "Entrevistas con 30–100 clientes potenciales (no amigos/familia). Encuestas, landing page con pre-venta o waitlist. Herramientas: Google Forms, Typeform, Carrd + Meta Ads baratos. Meta: ¿Al menos 40 % dicen “lo compraría ahora”?"
      },
      {
        subtitle: "Crea tu Canvas o One-Page Business Model (Lean Canvas o Business Model Canvas).",
        desc: "Incluye: segmentos de clientes, canales, ingresos, costos, métricas clave."
      }
    ]
  },
  {
    title: "Fase 1: Pre-Seed / Validación Profunda",
    time: "Meses 3–9",
    icon: "🌱",
    color: "from-emerald-400 to-green-500",
    shadow: "shadow-green-200",
    items: [
      {
        subtitle: "Forma el equipo fundador (co-founders).",
        desc: "Busca complementariedad: técnico + negocio + producto/ventas. Firma acuerdos de co-fundadores (vesting 4 años + cliff 1 año)."
      },
      {
        subtitle: "Desarrolla el Producto Mínimo Viable (MVP).",
        desc: "La versión más simple que valida la hipótesis principal. Puede ser: no-code (Bubble, Glide, Webflow), prototipo clickable (Figma), servicio manual primero."
      },
      {
        subtitle: "Lanza el MVP y mide feedback real (Build → Measure → Learn).",
        desc: "Primeros 10–50 usuarios reales (no beta amigos). Métricas clave: retención día 1/7/30, uso activo, NPS, churn."
      },
      {
        subtitle: "Itera basado en datos (pivot, persevere o kill).",
        desc: "Si no hay tracción real → ajusta o cambia idea."
      },
      {
        subtitle: "Aspectos legales básicos (no lo dejes para después).",
        desc: "Elige estructura: SRL/SA en Latam, C-Corp si buscas VC global (Delaware ideal). Registra la empresa (en El Salvador: CNR, Ministerio de Economía). Acuerdos de accionistas, IP assignment, NDA. Abre cuenta bancaria empresarial."
      }
    ]
  },
  {
    title: "Fase 2: Seed / Primeras Ventas y Tracción",
    time: "Meses 9–18",
    icon: "🚀",
    color: "from-blue-400 to-indigo-500",
    shadow: "shadow-blue-200",
    items: [
      {
        subtitle: "Consigue primeras ventas pagadas (tracción es rey).",
        desc: "Bootstrapping o pre-ventas. Precios: empieza alto para validar disposición a pagar."
      },
      {
        subtitle: "Construye métricas de Product-Market Fit (PMF).",
        desc: "Regla Sean Ellis: ≥40 % “muy decepcionado” si desaparece. Otras: 10–20 % MoM crecimiento sostenido, LTV > 3× CAC."
      },
      {
        subtitle: "Prepara pitch deck y busca financiación seed (si necesitas).",
        desc: "Deck de 10–15 slides: problema, solución, mercado, tracción, equipo, ask. Fuentes: ángeles, aceleradoras (Y Combinator, 500 Startups, locales), FFF (friends/family/fools), crowdfunding."
      },
      {
        subtitle: "Contrata primeros empleados clave (no más de 5–8 al inicio).",
        desc: "Ventas, customer success, desarrollo."
      },
      {
        subtitle: "Implementa finanzas básicas (no lo ignores).",
        desc: "Contabilidad simple (QuickBooks, Xero). Runway: calcula cuánto tiempo sobrevives con cash actual."
      }
    ]
  },
  {
    title: "Fase 3: Growth / Escalabilidad",
    time: "Meses 18–48+",
    icon: "📈",
    color: "from-purple-400 to-fuchsia-500",
    shadow: "shadow-purple-200",
    items: [
      {
        subtitle: "Consigue Product-Market Fit confirmado + Go-to-Market sólido.",
        desc: "Canal de adquisición repeatable y escalable (SEO, paid ads, partnerships, content, viral). Unit economics positivos: LTV:CAC > 3, payback < 12 meses."
      },
      {
        subtitle: "Levanta rondas Serie A/B (si buscas hipercrecimiento).",
        desc: "VC: métricas fuertes + equipo + mercado grande. Dilución: cuida no perder control temprano."
      },
      {
        subtitle: "Escala operaciones (proceso y cultura).",
        desc: "Contrata VP de áreas (marketing, producto, operaciones). Implementa OKRs, procesos, herramientas (Notion/Slack/Linear/HubSpot). Expansión geográfica o nuevos productos."
      },
      {
        subtitle: "Construye marca y comunidad (moat a largo plazo).",
        desc: "Contenido, redes, partnerships, PR."
      },
      {
        subtitle: "Cumplimiento y madurez (legal, fiscal, compliance).",
        desc: "GDPR/CCPA si aplicas, auditorías, seguros, patentes si tech."
      }
    ]
  },
  {
    title: "Fase 4: Maturity / Exit",
    time: "Años 4–10+",
    icon: "🏁",
    color: "from-slate-700 to-slate-900",
    shadow: "shadow-slate-300",
    items: [
      {
        subtitle: "Alcanza madurez operativa (revenue estable, eficiencia).",
        desc: "Margen bruto > 70–80 %, EBITDA positivo."
      },
      {
        subtitle: "Planea y ejecuta exit (opcional pero común en startups VC-backed).",
        desc: "Opciones: Adquisición (M&A), IPO (salida a bolsa), Secondary sale (venta parcial de acciones), Permanecer independiente (bootstrapped o lifestyle)."
      }
    ]
  }
];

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
  const [activePhase, setActivePhase] = useState<number | null>(null);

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
            En NewBank creemos en ti y en tus proyectos.
          </h1>
          <div className="text-sm sm:text-base text-slate-600 mb-6 sm:mb-8 space-y-4 text-left">
            <p className="font-bold text-slate-800">No somos solo una plataforma: somos una comunidad real que apuesta por tus ideas.</p>
            <p>Cuando demuestras compromiso, consistencia y seriedad, avanzando paso a paso, nosotros entramos en acción para impulsarte de verdad:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Te ayudamos a encontrar capital inteligente cuando lo necesitas</li>
              <li>Mentoría personalizada de quienes ya lo lograron</li>
              <li>Contactos valiosos que abren puertas</li>
              <li>Difusión para que tu proyecto llegue lejos</li>
              <li>Estructura y herramientas para que crezcas de forma sólida y sostenible</li>
            </ul>
            <p className="font-medium">Lo que sea necesario para llevar tu idea al siguiente nivel… y más allá, de la mejor manera posible.</p>
            <p className="font-bold text-slate-800 mt-4">Regístrate hoy mismo y descubre:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Cómo encontrar el punto de partida al éxito</li>
              <li>Las oportunidades reales que estamos creando para emprendedores como tú</li>
              <li>Cómo la comunidad ya está apoyando proyectos que empezaron igual que el tuyo</li>
            </ul>
            <p className="font-medium italic mt-4">Tu futuro financiero no espera. Tu proyecto merece aliados que crean en él tanto como tú.<br/>Únete ahora y construyamos juntos lo que viene.</p>
          </div>
          <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
            {user ? <Link to="/apply" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl shadow-blue-100 transition">Solicitar $25</Link> : <Link to="/register" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl transition">Registrarme</Link>}
          </div>
        </div>
        <div className="relative mt-8 lg:mt-0">
          <img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1974&auto=format&fit=crop" className="rounded-3xl shadow-2xl border-4 border-white object-cover h-[250px] sm:h-[450px] w-full" alt="Hero" />
        </div>
      </div>

      {/* Sección Promocional ADOC */}
      <div className="mb-16 sm:mb-24">
        <div className="bg-gradient-to-br from-red-600 to-red-800 rounded-[2rem] p-6 sm:p-10 text-white shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-black/10 rounded-full -ml-20 -mb-20 blur-2xl"></div>
          
          <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
            <div className="flex-1 text-center md:text-left">
              <div className="inline-block bg-white/20 backdrop-blur-md px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-4">
                Alianza Exclusiva
              </div>
              <h2 className="text-2xl sm:text-4xl font-black mb-4 leading-tight">
                Te invitamos a ser parte de <span className="text-yellow-400">PUNTOS DE DESCUENTO ADOC</span>
              </h2>
              <p className="text-lg sm:text-xl font-bold mb-6 text-red-100">
                Gana <span className="text-yellow-400 text-2xl">1000 puntos</span> de bienvenida al usar mi código: <span className="bg-white text-red-700 px-3 py-1 rounded-lg font-black tracking-wider">463040</span>
              </p>
              <div className="flex flex-wrap justify-center md:justify-start gap-4 mb-8">
                <div className="bg-white/10 backdrop-blur-sm p-3 rounded-2xl border border-white/20 flex flex-col items-center min-w-[100px]">
                  <span className="text-2xl mb-1">📲</span>
                  <span className="text-[10px] font-black uppercase">Descarga</span>
                </div>
                <div className="bg-white/10 backdrop-blur-sm p-3 rounded-2xl border border-white/20 flex flex-col items-center min-w-[100px]">
                  <span className="text-2xl mb-1">✍️</span>
                  <span className="text-[10px] font-black uppercase">Regístrate</span>
                </div>
                <div className="bg-white/10 backdrop-blur-sm p-3 rounded-2xl border border-white/20 flex flex-col items-center min-w-[100px]">
                  <span className="text-2xl mb-1">💰</span>
                  <span className="text-[10px] font-black uppercase">Gana</span>
                </div>
              </div>
              <p className="text-xl font-black italic text-yellow-400 mb-6">¡Que lo disfrutes!</p>
            </div>
            
            <div className="w-full md:w-auto flex flex-col gap-4 min-w-[240px]">
              <p className="text-sm font-black uppercase tracking-widest text-center md:text-left opacity-80">Descarga la App aquí:</p>
              <a 
                href="https://play.google.com/store/apps/details?id=com.intelik.appadoc&pcampaignid=web_share" 
                target="_blank" 
                rel="noopener noreferrer"
                className="bg-black text-white px-6 py-4 rounded-2xl flex items-center gap-4 hover:scale-105 transition-transform shadow-xl border border-white/10"
              >
                <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Playstore" className="h-8" />
                <div className="flex flex-col items-start">
                  <span className="text-[10px] uppercase font-black opacity-60 leading-none">Disponible en</span>
                  <span className="text-lg font-bold leading-none">Google Play</span>
                </div>
              </a>
              <a 
                href="https://apps.apple.com/us/app/puntos-adoc/id1636628003" 
                target="_blank" 
                rel="noopener noreferrer"
                className="bg-white text-slate-900 px-6 py-4 rounded-2xl flex items-center gap-4 hover:scale-105 transition-transform shadow-xl"
              >
                <img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" alt="Appstore" className="h-8" />
                <div className="flex flex-col items-start">
                  <span className="text-[10px] uppercase font-black opacity-60 leading-none">Descargar en</span>
                  <span className="text-lg font-bold leading-none">App Store</span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2 uppercase tracking-tighter">Red Global de Confianza</h2>
          <p className="text-sm text-slate-500 max-w-2xl mx-auto">Explora los scores dinámicos de nuestra comunidad (escala de 0 a 300 puntos).</p>
          <p className="text-[10px] font-black text-blue-600 uppercase mt-4 max-w-2xl mx-auto tracking-widest leading-relaxed">Por cada dólar que ahorres, podrás otorgar un punto de confianza a tus amigos y conocidos. Solo tienes que seleccionar las flechas en su indicador de score.</p>
          
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider max-w-4xl mx-auto">
            <div className="flex items-center gap-2 px-4 py-3 bg-blue-50 text-blue-700 rounded-2xl border border-blue-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
              <span className="text-left">Mínimo para solicitar financiamiento: ≥ 100 puntos (sin penalizaciones activas)</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-3 bg-green-50 text-green-700 rounded-2xl border border-green-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0"></span>
              <span className="text-left">Recomendado para aprobación rápida: ≥ 150 puntos (acceso a mejores términos)</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-700 rounded-2xl border border-red-100 shadow-sm flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"></span>
              <span className="text-left">Bloqueado: &lt; 100 puntos (o con penalizaciones por devoluciones o reportes negativos)</span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 rounded-[2rem] sm:rounded-[3rem] shadow-2xl border border-slate-800 overflow-hidden relative min-h-[400px] sm:min-h-[600px] flex items-center justify-center">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:40px_40px] opacity-30"></div>
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-slate-900 pointer-events-none"></div>
          {loadingMap ? <div className="animate-pulse font-black uppercase text-blue-500 tracking-widest z-10">Inicializando Red Global...</div> : (
            <div className="w-full h-full p-4 flex items-center justify-center relative z-10">
              <svg viewBox="0 0 800 600" className="w-full h-auto max-w-full drop-shadow-2xl" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="6" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <filter id="nodeGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  {nodes.map(node => (
                    <pattern key={`p-${node.id}`} id={`img-${node.id}`} patternUnits="objectBoundingBox" width="1" height="1">
                      <image href={node.image || `https://ui-avatars.com/api/?name=${node.name}&background=random`} x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" style={{ filter: 'blur(4px)' }} />
                    </pattern>
                  ))}
                </defs>
                {edges.map((edge, i) => {
                  const s = nodes.find(n => n.id === edge.source); const t = nodes.find(n => n.id === edge.target);
                  if (!s || !t) return null;
                  const isVisible = isEdgeVisible(edge);
                  return (
                    <g key={i}>
                      <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke={isVisible ? "#3b82f6" : "#334155"} strokeWidth={isVisible ? "2" : "1"} style={{ opacity: isVisible ? 0.6 : 0.2 }} filter={isVisible ? "url(#glow)" : ""} />
                      {isVisible && (
                        <circle r="3" fill="#60a5fa" filter="url(#glow)">
                          <animateMotion dur={`${2 + (i % 3)}s`} repeatCount="indefinite" path={`M ${s.x} ${s.y} L ${t.x} ${t.y}`} />
                        </circle>
                      )}
                    </g>
                  );
                })}
                {nodes.map(node => {
                  const isVisible = isNodeVisible(node.id);
                  const isFocused = focusedNodeId === node.id;
                  return (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`} className="cursor-pointer transition-transform duration-300 hover:scale-110" onMouseEnter={() => setFocusedNodeId(node.id)} onMouseLeave={() => setFocusedNodeId(null)} style={{ opacity: isVisible ? 1 : 0.1 }}>
                    {/* Outer glow ring */}
                    <circle r="34" fill="none" stroke={node.isDefaulter ? '#ef4444' : '#3b82f6'} strokeWidth="2" opacity="0.5" filter="url(#nodeGlow)">
                      <animate attributeName="r" values="32;36;32" dur="2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.3;0.7;0.3" dur="2s" repeatCount="indefinite" />
                    </circle>
                    <circle r="30" fill={`url(#img-${node.id})`} stroke={node.isDefaulter ? '#ef4444' : '#0ea5e9'} strokeWidth="3" />
                    
                    {/* Insignia de Verificación */}
                    {node.isVerified && (
                      <g transform="translate(20, -20)">
                        <circle r="12" fill="#10b981" stroke="#0f172a" strokeWidth="2" />
                        <path d="M-4 0 L-1 3 L4 -2" fill="none" stroke="white" strokeWidth="2" transform="translate(0, 0)" />
                      </g>
                    )}

                    <g transform="translate(0, 45)" className="transition-all duration-300">
                      <rect x="-45" y="-12" width="90" height="32" rx="8" fill="#1e293b" stroke="#334155" strokeWidth="1" className="shadow-xl" />
                      <text y="0" textAnchor="middle" className="text-[10px] font-black uppercase fill-white tracking-wider">{node.name.substring(0, 12)}{node.name.length > 12 ? '.' : ''}</text>
                      <text y="12" textAnchor="middle" className="text-[10px] font-black fill-blue-400">{node.score} pts</text>
                    </g>

                    {/* Botones estilo Reddit para regalar puntos (Up/Down) */}
                    <g 
                      transform="translate(-50, -10) scale(1.2)" 
                      className={`cursor-pointer transition-all duration-300 ${isFocused ? 'opacity-100 scale-125' : 'opacity-0 scale-50'}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); handleGiftPoints(node.id, 'up'); }}
                    >
                      <circle r="12" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                      <path 
                        d="M-4 2 L0 -3 L4 2 H2 V6 H-2 V2 Z" 
                        fill="#10b981" 
                        className="transition-transform hover:scale-110 drop-shadow-md" 
                      />
                    </g>
                    <g 
                      transform="translate(50, -10) scale(1.2)" 
                      className={`cursor-pointer transition-all duration-300 ${isFocused ? 'opacity-100 scale-125' : 'opacity-0 scale-50'}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); handleGiftPoints(node.id, 'down'); }}
                    >
                      <circle r="12" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                      <path 
                        d="M-4 -2 L0 3 L4 -2 H2 V-6 H-2 V-2 Z" 
                        fill="#ef4444" 
                        className="transition-transform hover:scale-110 drop-shadow-md" 
                      />
                    </g>
                  </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className="mt-24 max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mb-4 uppercase tracking-tighter">El Camino del Emprendedor</h2>
          <p className="text-sm sm:text-base text-slate-500 max-w-2xl mx-auto font-medium">Conoce las fases clave para llevar tu idea desde cero hasta el éxito. Haz clic en cada fase para explorar los detalles.</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
          {startupPhases.map((phase, idx) => {
            const isActive = activePhase === idx;
            return (
              <div 
                key={idx}
                onClick={() => setActivePhase(isActive ? null : idx)}
                className={`relative bg-white rounded-3xl border border-slate-100 p-6 cursor-pointer transition-all duration-500 overflow-hidden group ${isActive ? `shadow-2xl ring-4 ring-offset-2 ring-slate-100 scale-[1.02] ${phase.shadow}` : 'shadow-md hover:shadow-xl hover:-translate-y-1'}`}
              >
                <div className={`absolute top-0 left-0 w-full h-2 bg-gradient-to-r ${phase.color}`}></div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <span className="text-4xl drop-shadow-sm group-hover:scale-110 transition-transform">{phase.icon}</span>
                    <div>
                      <h3 className="font-black text-slate-900 text-lg leading-tight">{phase.title.split(':')[0]}</h3>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{phase.time}</p>
                    </div>
                  </div>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center bg-slate-50 text-slate-400 transition-transform duration-300 ${isActive ? 'rotate-180 bg-slate-100 text-slate-900' : ''}`}>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
                <h4 className="font-black text-sm text-slate-700 mb-2">{phase.title.split(':')[1]?.trim()}</h4>
                
                <div className={`grid transition-all duration-500 ease-in-out ${isActive ? 'grid-rows-[1fr] opacity-100 mt-6' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden">
                    <ul className="space-y-5">
                      {phase.items.map((item, i) => (
                        <li key={i} className="relative pl-4">
                          <div className={`absolute left-0 top-1.5 w-1.5 h-1.5 rounded-full bg-gradient-to-r ${phase.color}`}></div>
                          <p className="text-xs font-black text-slate-800 mb-1 leading-snug">{item.subtitle}</p>
                          <p className="text-[10px] font-medium text-slate-500 leading-relaxed">{item.desc}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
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
  const [step, setStep] = useState(0); 
  const [visible, setVisible] = useState(false);
  const [diamondFrame, setDiamondFrame] = useState(0);
  const [count, setCount] = useState(0);
  const [interestRate, setInterestRate] = useState(25);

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

  // Diamond Loop Animation
  useEffect(() => {
    if (!visible) return;
    let frame = 0;
    const interval = setInterval(() => {
      frame = (frame + 1) % 62;
      setDiamondFrame(frame);
    }, 50);
    return () => clearInterval(interval);
  }, [visible]);

  const runSequence = async () => {
    // Step 1: 100 Diamonds
    setStep(1);
    animateCount(0, 100, 2000);
    await new Promise(r => setTimeout(r, 5000));

    // Step 2: 200 Diamonds
    setStep(2);
    animateCount(100, 200, 2000);
    await new Promise(r => setTimeout(r, 5000));

    // Step 3: 300 Diamonds
    setStep(3);
    animateCount(200, 300, 2000);
    await new Promise(r => setTimeout(r, 5000));

    // Step 4: Surprise Gift
    setStep(4);
    // Animate interest rate drop
    setTimeout(() => {
      const rateInterval = setInterval(() => {
        setInterestRate(prev => {
          if (prev <= 15) {
            clearInterval(rateInterval);
            return 15;
          }
          return prev - 1;
        });
      }, 100);
    }, 1000);
    
    await new Promise(r => setTimeout(r, 6000));

    // Step 5: Button
    setStep(5);
    
    // Auto-click after delay
    setTimeout(() => {
      handleCloseAndRedirect();
    }, 3000);
  };

  const animateCount = (start: number, end: number, duration: number) => {
    const startTime = performance.now();
    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out quart
      const ease = 1 - Math.pow(1 - progress, 4);
      setCount(Math.floor(start + (end - start) * ease));

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    requestAnimationFrame(animate);
  };

  const handleCloseAndRedirect = () => {
    setVisible(false);
    const links = Array.from(document.querySelectorAll('a'));
    const registerLink = links.find(el => el.textContent?.includes('Registrarme'));
    if (registerLink) {
      (registerLink as HTMLElement).click();
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[99999] bg-slate-900/95 backdrop-blur-2xl flex items-center justify-center overflow-hidden text-white font-sans pointer-events-auto">
      <style>{`
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-20px); } }
        @keyframes shine { 0% { background-position: 200% center; } 100% { background-position: -200% center; } }
        @keyframes pulse-glow { 0%, 100% { box-shadow: 0 0 20px rgba(0,255,255,0.5); } 50% { box-shadow: 0 0 50px rgba(0,255,255,0.8); } }
        @keyframes slide-down { from { opacity: 0; transform: translateY(-50px) scale(0.8); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes burst { 0% { transform: scale(0); opacity: 0; } 50% { opacity: 1; } 100% { transform: scale(2); opacity: 0; } }
        .animate-float { animation: float 3s ease-in-out infinite; }
        .animate-slide-down { animation: slide-down 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .text-shine { background: linear-gradient(to right, #fff 20%, #ffd700 40%, #ffd700 60%, #fff 80%); background-size: 200% auto; -webkit-background-clip: text; -webkit-text-fill-color: transparent; animation: shine 3s linear infinite; }
        .card-glow { box-shadow: 0 0 60px rgba(0,255,255,0.2); border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.05); backdrop-filter: blur(20px); }
        .diamond-burst { position: absolute; width: 10px; height: 10px; background: cyan; border-radius: 50%; animation: burst 1s linear forwards; }
      `}</style>

      {/* Dynamic Background Effects */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-blue-600/20 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-cyan-400/10 rounded-full blur-[80px] animate-ping" style={{ animationDuration: '4s' }}></div>
        
        {/* Flying Particles */}
        {[...Array(30)].map((_, i) => (
          <div key={i} className="absolute w-1 h-1 bg-white rounded-full opacity-70" style={{
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            animation: `float ${2 + Math.random() * 4}s infinite`,
            animationDelay: `${Math.random() * 2}s`,
            boxShadow: '0 0 10px white'
          }} />
        ))}
      </div>

      <div className="relative z-10 max-w-4xl w-full p-4 text-center flex flex-col items-center justify-center h-full">
        
        {/* STEP 1: 100 Diamonds */}
        {step === 1 && (
          <div className="animate-slide-down flex flex-col items-center w-full">
            <h1 className="text-lg sm:text-2xl md:text-7xl font-black uppercase tracking-tighter mb-3 sm:mb-5 text-shine drop-shadow-2xl px-1 leading-tight">
              ¡Bienvenido! <br/> <span className="text-base sm:text-xl md:text-5xl text-white block mt-1">Gracias por tu primer pago 🎉</span>
            </h1>
            <p className="text-[10px] sm:text-base md:text-3xl font-bold text-cyan-300 mb-3 sm:mb-6 uppercase tracking-widest animate-pulse">Hemos desbloqueado para ti</p>
            
            <div className="relative mb-4 sm:mb-8">
               <div className="absolute inset-0 bg-cyan-500 blur-[30px] sm:blur-[50px] opacity-40 animate-pulse"></div>
               <img 
                 src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
                 className="w-24 h-24 sm:w-36 sm:h-36 md:w-64 md:h-64 object-contain relative z-10 drop-shadow-[0_0_30px_rgba(0,255,255,0.8)]"
                 alt="Diamond"
               />
            </div>

            <div className="card-glow rounded-[2rem] sm:rounded-[3rem] p-6 sm:p-8 md:p-12 w-full max-w-[90%] sm:max-w-lg transform transition-all hover:scale-105 border-t-4 border-cyan-400 mx-auto">
              <div className="text-2xl sm:text-4xl md:text-9xl font-black text-white mb-1 sm:mb-3 drop-shadow-[0_0_20px_rgba(0,255,255,1)] flex justify-center items-center gap-0.5 sm:gap-2">
                {count} <span className="text-sm sm:text-lg">💎</span>
              </div>
              <div className="text-sm sm:text-lg md:text-5xl font-black text-cyan-300 uppercase mb-0.5 sm:mb-2">Préstamo de $25</div>
              <div className="text-[8px] sm:text-[10px] md:text-2xl font-bold text-slate-300 uppercase tracking-widest bg-white/10 py-0.5 px-1 sm:py-1 sm:px-3 rounded-full inline-block">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 2: 200 Diamonds */}
        {step === 2 && (
          <div className="animate-slide-down flex flex-col items-center w-full">
            <h1 className="text-lg sm:text-2xl md:text-6xl font-black uppercase tracking-tighter mb-3 sm:mb-5 text-white drop-shadow-xl px-1 leading-tight">Pero eso no es todo...</h1>
            <p className="text-[10px] sm:text-base md:text-3xl font-bold text-purple-300 mb-3 sm:mb-6 uppercase tracking-widest">Desbloqueamos para ti</p>
            
            <div className="relative mb-4 sm:mb-8">
               <div className="absolute inset-0 bg-purple-500 blur-[40px] sm:blur-[60px] opacity-50 animate-pulse"></div>
               <img 
                 src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
                 className="w-32 h-32 sm:w-44 sm:h-44 md:w-72 md:h-72 object-contain relative z-10 drop-shadow-[0_0_40px_rgba(168,85,247,0.8)]"
                 alt="Diamond"
               />
            </div>

            <div className="card-glow rounded-[2rem] sm:rounded-[3rem] p-6 sm:p-8 md:p-12 w-full max-w-[90%] sm:max-w-lg transform transition-all hover:scale-105 border-t-4 border-purple-400 mx-auto">
              <div className="text-2xl sm:text-4xl md:text-9xl font-black text-white mb-1 sm:mb-3 drop-shadow-[0_0_20px_rgba(168,85,247,1)] flex justify-center items-center gap-0.5 sm:gap-2">
                {count} <span className="text-sm sm:text-lg">💎</span>
              </div>
              <div className="text-sm sm:text-lg md:text-5xl font-black text-purple-300 uppercase mb-0.5 sm:mb-2">Préstamo de $50</div>
              <div className="text-[8px] sm:text-[10px] md:text-2xl font-bold text-slate-300 uppercase tracking-widest bg-white/10 py-0.5 px-1 sm:py-1 sm:px-3 rounded-full inline-block">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 3: 300 Diamonds */}
        {step === 3 && (
          <div className="animate-slide-down flex flex-col items-center w-full">
            <h1 className="text-lg sm:text-2xl md:text-7xl font-black uppercase tracking-tighter mb-3 sm:mb-5 text-shine drop-shadow-2xl px-1 leading-tight">¡Andas de suerte!</h1>
            <p className="text-[10px] sm:text-base md:text-3xl font-bold text-yellow-300 mb-3 sm:mb-6 uppercase tracking-widest animate-bounce">Se ha desbloqueado para ti</p>
            
            <div className="relative mb-4 sm:mb-8">
               <div className="absolute inset-0 bg-yellow-500 blur-[50px] sm:blur-[70px] opacity-60 animate-pulse"></div>
               <img 
                 src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
                 className="w-40 h-40 sm:w-52 sm:h-52 md:w-80 md:h-80 object-contain relative z-10 drop-shadow-[0_0_50px_rgba(255,215,0,0.9)]"
                 alt="Diamond"
               />
            </div>

            <div className="card-glow rounded-[2rem] sm:rounded-[3rem] p-6 sm:p-8 md:p-12 w-full max-w-[90%] sm:max-w-lg transform transition-all hover:scale-105 border-t-4 border-yellow-400 shadow-[0_0_100px_rgba(255,215,0,0.3)] mx-auto">
              <div className="text-2xl sm:text-4xl md:text-9xl font-black text-white mb-1 sm:mb-3 drop-shadow-[0_0_30px_rgba(255,215,0,1)] flex justify-center items-center gap-0.5 sm:gap-2">
                {count} <span className="text-sm sm:text-lg">💎</span>
              </div>
              <div className="text-sm sm:text-lg md:text-5xl font-black text-yellow-300 uppercase mb-0.5 sm:mb-2">Préstamo de $75</div>
              <div className="text-[8px] sm:text-[10px] md:text-2xl font-bold text-slate-300 uppercase tracking-widest bg-white/10 py-0.5 px-1 sm:py-1 sm:px-3 rounded-full inline-block">Tasa de Interés: 25%</div>
            </div>
          </div>
        )}

        {/* STEP 4 & 5: FINAL SURPRISE */}
        {(step === 4 || step === 5) && (
          <div className="animate-slide-down flex flex-col items-center justify-center h-full w-full px-4">
            <div className="text-6xl sm:text-9xl mb-4 sm:mb-8 animate-bounce drop-shadow-[0_0_30px_rgba(255,215,0,0.8)]">🎁</div>
            <h1 className="text-lg sm:text-2xl md:text-7xl font-black uppercase tracking-tighter mb-3 sm:mb-6 text-shine leading-tight">
              ¡Espera! <br/> <span className="block mt-1">Hay un regalo más</span>
            </h1>
            
            <div className="bg-gradient-to-br from-yellow-900/80 to-orange-900/80 rounded-[1.5rem] sm:rounded-[3rem] p-5 sm:p-10 md:p-16 border-4 border-yellow-400 shadow-[0_0_150px_rgba(255,215,0,0.4)] backdrop-blur-xl max-w-[95%] sm:max-w-3xl relative overflow-hidden mx-auto">
              <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-20 animate-pulse"></div>
              
              <p className="text-sm sm:text-lg md:text-4xl font-black text-white mb-2 sm:mb-5 uppercase leading-tight relative z-10">
                Te regalamos <span className="text-yellow-300 text-shine block sm:inline mt-0.5 sm:mt-0">disminución de intereses</span> en tus próximos préstamos
              </p>
              
              <div className="flex items-center justify-center gap-1.5 sm:gap-3 mb-2 sm:mb-5 relative z-10">
                 <div className="text-base sm:text-xl font-bold text-slate-400 line-through decoration-red-500 decoration-4">25%</div>
                 <div className="text-xl sm:text-3xl font-black text-green-400 animate-pulse">→</div>
                 <div className="text-3xl sm:text-5xl font-black text-yellow-300 drop-shadow-[0_0_20px_rgba(255,215,0,1)]">{interestRate}%</div>
              </div>

              <p className="text-[9px] sm:text-sm md:text-2xl font-bold text-slate-200 uppercase tracking-widest relative z-10 bg-black/30 py-1 px-2 sm:py-1.5 sm:px-4 rounded-full inline-block">
                ¡Aprovecha esta ventaja exclusiva ahora!
              </p>
            </div>

            {step === 5 && (
              <button 
                onClick={handleCloseAndRedirect}
                className="mt-4 sm:mt-8 bg-white text-slate-900 px-4 py-2 sm:px-8 sm:py-3 rounded-full text-[9px] sm:text-base font-black uppercase tracking-widest hover:scale-110 hover:bg-cyan-50 transition-all shadow-[0_0_60px_rgba(255,255,255,0.6)] animate-pulse cursor-pointer relative z-50 w-full sm:w-auto max-w-[200px] sm:max-w-none mx-auto"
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