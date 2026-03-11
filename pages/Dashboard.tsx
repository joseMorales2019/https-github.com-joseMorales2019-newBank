import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';

const extractWompiUrl = (input: string) => {
  if (!input) return '';
  // Si es el código del widget de Wompi, extraemos la URL
  if (input.includes('data-url-pago="')) {
    const match = input.match(/data-url-pago="([^"]+)"/);
    return match ? match[1] : input;
  }
  return input;
};

const ProductCarousel = ({ images, name }: { images: string[], name: string }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const validImages = images?.filter(Boolean) || [];

  useEffect(() => {
    if (validImages.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % validImages.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [validImages.length]);

  return (
    <div className="relative w-full h-full">
      <img 
        src={validImages[currentIndex] || 'https://picsum.photos/seed/product/800/800'} 
        alt={name}
        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
        referrerPolicy="no-referrer"
      />
      {validImages.length > 1 && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1 z-10">
          {validImages.map((_, i) => (
            <div 
              key={i} 
              className={`w-1.5 h-1.5 rounded-full transition-all ${i === currentIndex ? 'bg-white w-3' : 'bg-white/50'}`}
            ></div>
          ))}
        </div>
      )}
    </div>
  );
};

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

interface Comment {
  id: string;
  author_name: string;
  content: string;
  reply_content: string | null;
  created_at: string;
}

const Dashboard: React.FC<{ user: any }> = ({ user }) => {
  const navigate = useNavigate();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [isPosting, setIsPosting] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  useEffect(() => {
    const fetchTrustNetwork = async () => {
      setLoadingMap(true);
      try {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name, profile_image_url, is_hidden, reliability_score, is_verified');
        const { data: loans } = await supabase.from('loans').select('user_id, status');

        if (profiles) {
          const visibleProfiles = profiles.filter(p => !p.is_hidden);
          const defaulterIds = new Set(loans?.filter(l => l.status === 'DEFAULTED').map(l => l.user_id) || []);

          const newNodes: Node[] = visibleProfiles.map((p, i) => {
            const angle = (i / visibleProfiles.length) * 2 * Math.PI;
            const radius = 200; // Fixed radius for stability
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

          setNodes(newNodes);
        }
      } catch (err) { console.error(err); }
      finally { setLoadingMap(false); }
    };

    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        const { data } = await supabase
          .from('products')
          .select('*')
          .eq('is_visible', true)
          .order('created_at', { ascending: false });
        if (data) setProducts(data);
      } catch (err) { console.error(err); }
      finally { setLoadingProducts(false); }
    };

    fetchTrustNetwork(); 
    fetchComments();
    fetchProducts();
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
    return true;
  };

  const [hoveredProduct, setHoveredProduct] = useState<any>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [purchaseQuantity, setPurchaseQuantity] = useState(1);
  const [cardQuantities, setCardQuantities] = useState<Record<string, number>>({});

  const handleMouseEnter = (product: any) => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredProduct(product);
      setPurchaseQuantity(1);
    }, 300); // Pequeño delay para evitar disparos accidentales
  };

  const handlePurchase = async (product: any, quantity: number) => {
    if (product.id === 'ebaa7f29-69cf-4d5d-bb01-1952e5c7e171') {
      try {
        const cantidadElement = document.getElementById("cantidad") as HTMLInputElement;
        const cantidad = cantidadElement ? cantidadElement.value : quantity.toString();
        
        const res = await fetch(
          "https://stqthrzbvuqcavtsonba.supabase.co/functions/v1/crear-pago",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              product_id: "ebaa7f29-69cf-4d5d-bb01-1952e5c7e171",
              quantity: cantidad
            })
          }
        );
        const data = await res.json();
        window.location.href = data.url_pago;
        return;
      } catch (err) {
        console.error("Error al procesar el pago especial:", err);
        alert("Hubo un error al procesar el pago.");
        return;
      }
    }

    if (!user) {
      alert("¡Hola! Para poder comprar, solo necesitas crear una cuenta o iniciar sesión.");
      return;
    }

    try {
      const totalPrice = product.price * quantity;
      const { error: orderError } = await supabase.from('product_orders').insert({
        user_id: user.id,
        product_id: product.id,
        quantity: quantity,
        total_price: totalPrice,
        status: 'PAID'
      });
      if (orderError) throw orderError;

      const cleanUrl = extractWompiUrl(product.wompi_link);
      const finalUrl = `${cleanUrl}${cleanUrl.includes('?') ? '&' : '?'}quantity=${quantity}&cantidad=${quantity}`;
      window.open(finalUrl, 'WompiPayment', 'width=600,height=800');
      setHoveredProduct(null);
    } catch (err) {
      console.error("Error al procesar la compra:", err);
      alert("Hubo un error al procesar tu orden.");
    }
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHoveredProduct(null);
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHoveredProduct(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 pb-32">
      {/* Ventana Emergente Detallada (Quick View) */}
      {hoveredProduct && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in sm:pointer-events-auto"
          onClick={handleMouseLeave}
        >
          <div 
            className="bg-white rounded-[2.5rem] max-w-3xl w-full max-h-[85vh] overflow-y-auto shadow-2xl flex flex-col md:flex-row overflow-hidden border border-white/20 pointer-events-auto animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:w-1/2 aspect-square bg-slate-50 relative">
              <ProductCarousel images={hoveredProduct.image_urls} name={hoveredProduct.name} />
              <div className="absolute top-4 left-4 bg-blue-600 text-white px-3 py-1 rounded-full font-black text-xs shadow-xl">
                ${hoveredProduct.price?.toFixed(2)}
              </div>
            </div>
            <div className="md:w-1/2 p-6 sm:p-8 flex flex-col">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-tighter leading-none mb-1">{hoveredProduct.name}</h2>
                  <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest bg-blue-50 px-2 py-0.5 rounded-full">Detalles del Producto</span>
                </div>
                <button onClick={handleMouseLeave} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors">
                  <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              
              <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-4 font-medium line-clamp-4">
                {hoveredProduct.description}
              </p>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="block text-[7px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Disponibilidad</span>
                  <span className="text-xs font-bold text-slate-700">{hoveredProduct.stock} Unidades</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="block text-[7px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Estado</span>
                  <span className={`text-xs font-bold ${hoveredProduct.stock > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {hoveredProduct.stock > 0 ? 'Disponible' : 'Agotado'}
                  </span>
                </div>
              </div>

              {hoveredProduct.stock > 0 && (
                <div className="mb-4">
                  <label className="block text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Cantidad a comprar</label>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setPurchaseQuantity(Math.max(1, purchaseQuantity - 1))}
                      className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center font-black text-slate-600 hover:bg-slate-200 transition-colors"
                    >-</button>
                    <input 
                      id="cantidad"
                      type="number" 
                      min="1" 
                      max={hoveredProduct.stock}
                      value={purchaseQuantity}
                      onChange={(e) => setPurchaseQuantity(Math.min(hoveredProduct.stock, Math.max(1, parseInt(e.target.value) || 1)))}
                      className="w-16 h-8 rounded-lg border border-slate-200 text-center font-bold text-sm focus:outline-none focus:border-blue-500"
                    />
                    <button 
                      onClick={() => setPurchaseQuantity(Math.min(hoveredProduct.stock, purchaseQuantity + 1))}
                      className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center font-black text-slate-600 hover:bg-slate-200 transition-colors"
                    >+</button>
                    <span className="text-[10px] font-bold text-slate-400 ml-2">Total: ${(hoveredProduct.price * purchaseQuantity).toFixed(2)}</span>
                  </div>
                </div>
              )}

              <div className="mt-auto space-y-2">
                {hoveredProduct.stock > 0 ? (
                  <>
                    <button 
                      onClick={() => handlePurchase(hoveredProduct, purchaseQuantity)}
                      className="w-full py-3 bg-blue-600 text-white rounded-xl font-black uppercase text-[10px] tracking-[0.15em] shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                    >
                      <span>🛒</span> Comprar Ahora
                    </button>
                    <button 
                      onClick={() => {
                        const message = encodeURIComponent(`Hola, me interesa el producto: ${hoveredProduct.name} (Cantidad: ${purchaseQuantity})`);
                        window.open(`https://wa.me/50370914941?text=${message}`, '_blank');
                      }}
                      className="w-full py-3 bg-green-500 text-white rounded-xl font-black uppercase text-[10px] tracking-[0.15em] shadow-lg shadow-green-100 hover:bg-green-600 transition-all flex items-center justify-center gap-2"
                    >
                      <span>💬</span> Solicitar por WhatsApp
                    </button>
                  </>
                ) : (
                  <button 
                    className="w-full py-3 bg-slate-900 text-white rounded-xl font-black uppercase text-[10px] tracking-[0.15em] shadow-lg flex items-center justify-center gap-2"
                  >
                    <span>⭐</span> Lista de Deseos
                  </button>
                )}
                <p className="text-[8px] text-slate-400 text-center font-bold uppercase tracking-widest">Pago seguro vía Wompi</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {!user && (
        <div className="mb-8 bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4 shadow-lg border border-white/10 relative overflow-hidden group">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
          <div className="relative z-10 text-center md:text-left">
            <h3 className="text-sm sm:text-base font-bold text-white mb-0.5">
              ¡Hola! Para poder comprar o guardar productos en tu lista de deseos, solo necesitas crear una cuenta o iniciar sesión como INVITADO
            </h3>
            <p className="text-blue-100 text-[9px] font-black uppercase tracking-widest opacity-80">
              Haz clic aquí y en segundos estarás listo:
            </p>
          </div>
          <Link 
            to="/register?type=invitado" 
            className="relative z-10 whitespace-nowrap bg-white text-blue-600 px-6 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-blue-50 transition-all transform active:scale-95"
          >
            Crear cuenta o iniciar sesión
          </Link>
        </div>
      )}
      {/* SECCIÓN DE PRODUCTOS PROPIOS - AHORA AL PRINCIPIO */}
      <div className="mb-24">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase italic tracking-tighter flex items-center gap-2">
            🛒 Productos Disponibles
          </h2>
          <div className="flex items-center gap-3 bg-blue-50 p-3 rounded-xl border border-blue-100">
            <p className="text-[10px] sm:text-xs font-bold text-blue-800 leading-tight">
              Si tienes problemas para pagar en linea puedes escribirme a mi WhatsApp para brindarte asistencia.
            </p>
            <button 
              onClick={() => window.open('https://wa.me/50370914941?text=Hola,%20necesito%20asistencia%20con%20mi%20pago%20en%20linea.', '_blank')}
              className="whitespace-nowrap px-3 py-1.5 bg-green-500 text-white text-[9px] font-black uppercase tracking-widest rounded-lg hover:bg-green-600 transition-colors shadow-sm"
            >
              Clic aqui para ayuda
            </button>
          </div>
        </div>
        {loadingProducts ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-8">
            {products.map(product => (
              <div 
                key={product.id} 
                className="bg-white rounded-xl sm:rounded-[2.5rem] shadow-lg overflow-hidden border border-slate-100 flex flex-col group hover:shadow-[0_20px_50px_rgba(0,0,0,0.1)] hover:-translate-y-4 hover:scale-[1.08] transition-all duration-500 z-0 hover:z-10"
              >
                {/* Carrusel de Imágenes Simple */}
                <div className="relative aspect-square bg-slate-50 overflow-hidden">
                  <ProductCarousel images={product.image_urls} name={product.name} />
                  {product.stock === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                      <span className="bg-red-600 text-white px-2 py-1 sm:px-4 sm:py-2 rounded-full font-black uppercase text-[8px] sm:text-xs tracking-widest animate-pulse shadow-2xl">Agotado</span>
                    </div>
                  )}
                  <div className="absolute top-1 right-1 sm:top-4 sm:right-4 bg-white/90 backdrop-blur-md px-2 py-0.5 sm:px-4 sm:py-1.5 rounded-full shadow-lg border border-slate-100">
                    <span className="text-blue-600 font-black text-[10px] sm:text-base">${product.price?.toFixed(2)}</span>
                  </div>
                </div>

                <div className="p-2 sm:p-8 flex flex-col flex-grow bg-gradient-to-b from-white to-slate-50/30">
                  <h3 
                    onClick={() => setHoveredProduct(product)}
                    className="text-[10px] sm:text-xl font-black text-slate-900 uppercase mb-1 sm:mb-3 line-clamp-1 group-hover:text-blue-600 transition-colors cursor-pointer hover:underline decoration-2 underline-offset-4"
                  >
                    {product.name}
                  </h3>
                  <p className="text-[8px] sm:text-sm text-slate-500 font-medium mb-3 sm:mb-6 line-clamp-2 sm:line-clamp-none group-hover:line-clamp-none transition-all duration-500 flex-grow leading-relaxed">{product.description}</p>
                  
                  <div className="flex items-center justify-between mb-3 sm:mb-6 border-t border-slate-100 pt-4">
                    <div className="flex flex-col">
                      <span className="text-[7px] sm:text-[9px] font-black uppercase text-slate-400 tracking-widest">Disponibilidad</span>
                      <span className="text-[8px] sm:text-xs font-bold text-slate-700">{product.stock} unidades</span>
                    </div>
                    {product.stock > 0 && (
                      <div className="flex flex-col items-end">
                        <div className="flex gap-1 mb-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
                          <span className="text-[8px] sm:text-[10px] font-black text-green-600 uppercase">En Stock</span>
                        </div>
                        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardQuantities(prev => ({ ...prev, [product.id]: Math.max(1, (prev[product.id] || 1) - 1) }));
                            }}
                            className="w-5 h-5 flex items-center justify-center text-[10px] font-black text-slate-500 hover:bg-slate-200 rounded"
                          >-</button>
                          <input 
                            id={product.id === 'ebaa7f29-69cf-4d5d-bb01-1952e5c7e171' ? 'cantidad' : `qty-${product.id}`}
                            type="number"
                            value={cardQuantities[product.id] || 1}
                            onChange={(e) => {
                              const val = Math.min(product.stock, Math.max(1, parseInt(e.target.value) || 1));
                              setCardQuantities(prev => ({ ...prev, [product.id]: val }));
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-8 bg-transparent text-center text-[10px] font-bold focus:outline-none"
                          />
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardQuantities(prev => ({ ...prev, [product.id]: Math.min(product.stock, (prev[product.id] || 1) + 1) }));
                            }}
                            className="w-5 h-5 flex items-center justify-center text-[10px] font-black text-slate-500 hover:bg-slate-200 rounded"
                          >+</button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-auto space-y-2">
                    {product.stock > 0 ? (
                      <>
                        <button 
                          onClick={() => {
                            if (!user && product.id !== 'ebaa7f29-69cf-4d5d-bb01-1952e5c7e171') {
                              navigate('/register?type=invitado');
                              return;
                            }
                            handlePurchase(product, cardQuantities[product.id] || 1);
                          }}
                          className="w-full py-2 sm:py-4 bg-blue-600 text-white rounded-lg sm:rounded-2xl font-black uppercase text-[8px] sm:text-xs tracking-[0.2em] text-center shadow-xl shadow-blue-200 hover:bg-blue-700 hover:shadow-blue-300 transition-all transform active:scale-95 flex items-center justify-center gap-2"
                        >
                          <span>🛒</span> Comprar Ahora
                        </button>
                        <button 
                          onClick={() => {
                            const qty = cardQuantities[product.id] || 1;
                            const message = encodeURIComponent(`Hola, me interesa el producto: ${product.name} (Cantidad: ${qty})`);
                            window.open(`https://wa.me/50370914941?text=${message}`, '_blank');
                          }}
                          className="w-full py-2 sm:py-4 bg-green-500 text-white rounded-lg sm:rounded-2xl font-black uppercase text-[8px] sm:text-xs tracking-[0.2em] text-center shadow-xl shadow-green-100 hover:bg-green-600 hover:shadow-green-200 transition-all transform active:scale-95 flex items-center justify-center gap-2"
                        >
                          <span>💬</span> Solicitar por WhatsApp
                        </button>
                      </>
                    ) : (
                      <button 
                        onClick={() => {
                          if (!user) {
                            navigate('/register?type=invitado');
                            return;
                          }
                          navigate('/register?type=invitado');
                        }}
                        className="w-full py-2 sm:py-4 bg-slate-900 text-white rounded-lg sm:rounded-2xl font-black uppercase text-[8px] sm:text-xs tracking-[0.2em] shadow-xl hover:bg-black transition-all transform active:scale-95 flex items-center justify-center gap-2"
                      >
                        <span>⭐</span> Añadir a Deseos
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {!loadingProducts && products.length === 0 && (
          <div className="text-center py-12 bg-slate-50 rounded-[2rem] border-2 border-dashed border-slate-200">
            <p className="text-slate-400 font-black uppercase text-xs tracking-widest italic">No hay productos disponibles en este momento</p>
          </div>
        )}
      </div>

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
            {user ? <Link to="/apply" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl shadow-blue-100 transition">Solicitar $25</Link> : <Link to="/register?type=invitado" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-black uppercase text-xs shadow-xl transition">Registrarme</Link>}
          </div>
        </div>
        <div className="relative mt-8 lg:mt-0">
          <img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1974&auto=format&fit=crop" className="rounded-3xl shadow-2xl border-4 border-white object-cover h-[250px] sm:h-[450px] w-full" alt="Hero" />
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

      {/* PIE DE PÁGINA: PERSONAS QUE HAN CONFIADO (MARQUEE) */}
      <div className="mt-24 border-t border-slate-100 pt-12 overflow-hidden">
        <h2 className="text-center text-xl font-black text-slate-900 uppercase tracking-tighter mb-12">
          personas que han confiado en nuestro servicio
        </h2>
        <div className="relative flex overflow-x-hidden">
          <div className="animate-marquee whitespace-nowrap flex gap-12 py-8 px-4">
            {nodes.map(node => (
              <div key={node.id} className="flex flex-col items-center gap-3 min-w-[140px]">
                <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 overflow-hidden relative shadow-lg">
                  <img 
                    src={node.image || `https://ui-avatars.com/api/?name=${node.name}&background=random`} 
                    alt={node.name} 
                    className="w-full h-full object-cover blur-md scale-110" 
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-center">
                  <p className="text-[10px] font-black uppercase text-slate-800 tracking-widest">{node.name}</p>
                  <p className="text-[10px] font-black text-blue-600">{node.score} PTS</p>
                </div>
              </div>
            ))}
            {/* Duplicado para loop infinito */}
            {nodes.map(node => (
              <div key={`${node.id}-dup`} className="flex flex-col items-center gap-3 min-w-[140px]">
                <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 overflow-hidden relative shadow-lg">
                  <img 
                    src={node.image || `https://ui-avatars.com/api/?name=${node.name}&background=random`} 
                    alt={node.name} 
                    className="w-full h-full object-cover blur-md scale-110" 
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-center">
                  <p className="text-[10px] font-black uppercase text-slate-800 tracking-widest">{node.name}</p>
                  <p className="text-[10px] font-black text-blue-600">{node.score} PTS</p>
                </div>
              </div>
            ))}
          </div>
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
        @keyframes marquee {
          0% { transform: translateX(-50%); }
          100% { transform: translateX(0); }
        }
        .animate-float { animation: float 3s ease-in-out infinite; }
        .animate-marquee { animation: marquee 40s linear infinite; }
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
      <style>{`
        .animate-fade-in { animation: fadeIn 0.3s ease-out forwards; }
        .animate-scale-up { animation: scaleUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scaleUp { from { opacity: 0; transform: scale(0.95) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
      `}</style>
    </div>
  );
};

export default Dashboard;