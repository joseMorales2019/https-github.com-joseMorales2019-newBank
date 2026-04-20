import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../supabase';
import { getResponse } from '../services/geminiService';

const FloatingAIChat: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState<{ role: 'user' | 'ai'; text: string; products?: any[] }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [productsContext, setProductsContext] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchProductsData = async () => {
      const { data } = await supabase.from('products').select('*').eq('is_visible', true);
      if (data) {
        setAllProducts(data);
        const context = data.map(p => 
          `${p.id} | ${p.name} | ${p.description || ''} | $${p.price}`
        ).join(' // ');
        setProductsContext(context);
      }
    };
    fetchProductsData();
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat]);

  const handleSend = async () => {
    if (!message.trim()) return;

    const userMsg = message.trim();
    setMessage('');
    setChat(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsLoading(true);

    try {
      const aiResponse = await getResponse(userMsg, productsContext);
      
      const suggestedProducts = aiResponse.product_ids 
        ? allProducts.filter(p => aiResponse.product_ids?.includes(p.id))
        : [];

      setChat(prev => [...prev, { 
        role: 'ai', 
        text: aiResponse.text, 
        products: suggestedProducts.length > 0 ? suggestedProducts : undefined 
      }]);
    } catch (error) {
      setChat(prev => [...prev, { role: 'ai', text: "Lo siento, tuve un problema. Intenta de nuevo." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleWhatsAppChat = (product: any) => {
    const message = encodeURIComponent(`Hola NewBank, vi este producto en el chat AI y me interesa: ${product.name}`);
    const waNumber = product.whatsapp_number || '50370914941';
    window.open(`https://wa.me/${waNumber}?text=${message}`, '_blank');
  };

  const handleBuyChat = (product: any) => {
    const checkoutUrl = product.wompi_url || `https://wa.me/50370914941?text=${encodeURIComponent(`Hola, quiero comprar: ${product.name}`)}`;
    window.open(checkoutUrl, '_blank');
  };

  return (
    <div className="fixed bottom-24 right-4 z-[9999] flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="w-80 h-[500px] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col mb-4"
          >
            <div className="bg-blue-600 p-4 flex items-center justify-between shadow-lg">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center text-white text-lg">🤖</div>
                <div>
                  <h3 className="text-white text-[10px] font-black uppercase tracking-widest">NewBank AI</h3>
                  <p className="text-blue-100 text-[8px] uppercase font-bold">Asistente de Ventas</p>
                </div>
              </div>
              <button 
                onClick={() => setIsOpen(false)} 
                className="text-white bg-white/10 hover:bg-white/20 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest transition-colors"
              >
                Cerrar
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
              {chat.length === 0 && (
                <div className="text-center py-12">
                  <motion.div 
                    animate={{ y: [0, -10, 0] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="text-4xl mb-4"
                  >
                    👋
                  </motion.div>
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest px-6 leading-relaxed">
                    Hola, soy NewBank AI. <br/> ¿Buscas algún producto específico en NewBank Store?
                  </p>
                </div>
              )}
              {chat.map((msg, i) => (
                <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[90%] px-4 py-2 rounded-2xl text-[11px] font-medium shadow-sm leading-relaxed ${
                    msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
                  }`}>
                    {msg.text}
                  </div>
                  
                  {msg.products && msg.products.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-2 w-full max-w-[90%]">
                      {msg.products.map(p => (
                        <div key={p.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm flex flex-col group">
                          <div className="h-24 overflow-hidden relative bg-slate-100 p-2">
                             <img 
                               src={p.image_url || (p.image_urls && p.image_urls[0])} 
                               alt={p.name} 
                               className="w-full h-full object-contain mix-blend-multiply group-hover:scale-110 transition-transform duration-500"
                               referrerPolicy="no-referrer"
                             />
                             <div className="absolute top-1 right-1 bg-blue-600 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-full">
                               ${p.price}
                             </div>
                          </div>
                          <div className="p-2 flex flex-col gap-1.5">
                            <h4 className="text-[10px] font-black text-slate-800 uppercase line-clamp-1">{p.name}</h4>
                            <div className="flex gap-1">
                              <button 
                                onClick={() => handleBuyChat(p)}
                                className="flex-1 py-1.5 bg-slate-900 text-white text-[8px] font-black uppercase rounded-lg hover:bg-blue-600 transition-colors"
                              >
                                Comprar
                              </button>
                              <button 
                                onClick={() => handleWhatsAppChat(p)}
                                className="w-7 h-7 flex items-center justify-center bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
                              >
                                <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 px-4 py-2 rounded-2xl flex gap-1">
                    <span className="w-1 h-1 bg-blue-400 rounded-full animate-bounce"></span>
                    <span className="w-1 h-1 bg-blue-400 rounded-full animate-bounce delay-75"></span>
                    <span className="w-1 h-1 bg-blue-400 rounded-full animate-bounce delay-150"></span>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-slate-100 bg-white flex gap-2">
              <input
                type="text"
                placeholder="Escribe tu consulta..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-full px-4 py-2 text-[11px] font-medium outline-none focus:border-blue-400 transition-colors"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              />
              <button
                onClick={handleSend}
                disabled={isLoading}
                className="w-10 h-10 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-full flex items-center justify-center text-white transition-all transform active:scale-90"
              >
                🚀
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl shadow-2xl transition-all transform hover:scale-110 active:rotate-12 ${
          isOpen ? 'bg-slate-900 rotate-90' : 'bg-blue-600 animate-pulse'
        }`}
      >
        {isOpen ? '❌' : '🤖'}
      </button>
    </div>
  );
};

export default FloatingAIChat;
