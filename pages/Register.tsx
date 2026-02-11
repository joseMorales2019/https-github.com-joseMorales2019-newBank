
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';

interface RegisterProps {
  onRegistered: (profile: any) => void;
}

const Register: React.FC<RegisterProps> = ({ onRegistered }) => {
  const [isLoginMode, setIsLoginMode] = useState(false);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [error, setError] = useState('');
  const [loginDui, setLoginDui] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const navigate = useNavigate();
  
  // Algoritmo de Confianza Inicial
  const [initialScore, setInitialScore] = useState(0);
  const [interviewFlags, setInterviewFlags] = useState({
    lowLight: false,
    noAudio: false,
    noQuestionnaire: false
  });

  const [formData, setFormData] = useState({
    fullName: '',
    dui: '',
    email: '',
    phone: '',
    address: '',
    workplace: '',
    bankAccount: '',
    bankName: '',
  });

  const [files, setFiles] = useState<{dui?: string, workplace?: string, selfie?: string}>({});
  const [references, setReferences] = useState<string[]>(['', '', '', '', '']);
  const [foundRefs, setFoundRefs] = useState<(any | null)[]>([null, null, null, null, null]);
  const [searchResults, setSearchResults] = useState<any[][]>([[], [], [], [], []]);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isCapturingDui, setIsCapturingDui] = useState(false);

  // Funciones de Validación Estrictas
  const validateFullName = (name: string) => {
    const trimmed = name.trim();
    const words = trimmed.split(/\s+/);
    const noSpecialChars = /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/.test(trimmed);
    return words.length >= 2 && noSpecialChars;
  };

  const validateDui = (dui: string) => /^\d{8}-\d$/.test(dui);
  const validateEmail = (email: string) => email.includes('@');
  const validatePhone = (phone: string) => /^\d{4}-\d{4}$/.test(phone);
  const validateBankAccount = (acc: string) => /^\d+$/.test(acc) && parseInt(acc) > 0;
  const validateBankName = (name: string) => name.trim().length > 0;
  const validateAddress = (addr: string) => addr.trim().split(/\s+/).length >= 2;

  const isStep1Valid = 
    validateFullName(formData.fullName) &&
    validateDui(formData.dui) &&
    validateEmail(formData.email) &&
    validatePhone(formData.phone) &&
    validateBankName(formData.bankName) &&
    validateBankAccount(formData.bankAccount);

  useEffect(() => {
    // Cálculo dinámico del score inicial durante el registro
    let score = 0;
    if (files.dui) score += 100; // DUI verificado
    
    if (step > 4) {
      let interviewScore = 100;
      if (interviewFlags.noAudio && interviewFlags.lowLight) interviewScore -= 100;
      else if (interviewFlags.noAudio) interviewScore -= 100;
      else if (interviewFlags.lowLight) interviewScore -= 50;
      if (interviewFlags.noQuestionnaire) interviewScore -= 100;
      score += Math.max(0, interviewScore);
    }
    setInitialScore(score);
  }, [files.dui, step, interviewFlags]);

  const base64ToBlob = (base64: string, contentType: string) => {
    const byteCharacters = atob(base64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
    return new Blob([new Uint8Array(byteNumbers)], { type: contentType });
  };

  const convertToWebP = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) { ctx.drawImage(img, 0, 0); resolve(canvas.toDataURL('image/webp', 0.8)); }
        else resolve(base64Str);
      };
    });
  };

  const checkDuiExists = async () => {
    setLoading(true);
    setError('');
    const cleanDui = formData.dui.replace(/-/g, '');
    const { data, error: fetchError } = await supabase
      .from('profiles')
      .select('id')
      .or(`dui.eq."${formData.dui}",dui.eq."${cleanDui}"`)
      .maybeSingle();

    setLoading(false);
    if (data) {
      setError('Este número de DUI ya se encuentra registrado en el sistema.');
      return true;
    }
    return false;
  };

  const handleNextStep1 = async () => {
    const exists = await checkDuiExists();
    if (!exists) setStep(2);
  };

  const handleGeo = () => {
    if (navigator.geolocation) {
      setGeoLoading(true); setError('');
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
          const data = await res.json();
          setFormData(prev => ({ ...prev, address: data.display_name }));
        } catch (e) { setError('No se pudo obtener la dirección exacta.'); }
        finally { setGeoLoading(false); }
      }, () => { setError('Permiso denegado.'); setGeoLoading(false); }, { enableHighAccuracy: true });
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) { setError('Sin acceso a cámara/audio.'); }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  const captureDuiPhoto = async () => {
    if (canvasRef.current && videoRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 640, 480);
        const webp = await convertToWebP(canvasRef.current.toDataURL('image/jpeg'));
        setFiles(prev => ({ ...prev, dui: webp }));
        setIsCapturingDui(false);
        stopCamera();
      }
    }
  };

  const captureSelfie = async () => {
    if (canvasRef.current && videoRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 640, 480);
        const webp = await convertToWebP(canvasRef.current.toDataURL('image/jpeg'));
        setFiles(prev => ({ ...prev, selfie: webp }));
        setInterviewFlags({
          lowLight: Math.random() > 0.9,
          noAudio: false,
          noQuestionnaire: false
        });
        stopCamera();
      }
    }
  };

  const searchReference = async (index: number, query: string) => {
    const cleanQuery = query.replace(/[-\s]/g, '');
    if (cleanQuery.length < 3) {
      setSearchResults(prev => { const n = [...prev]; n[index] = []; return n; });
      return;
    }
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, dui, profile_image_url')
      .or(`dui.eq."${query}",dui.eq."${cleanQuery}",full_name.ilike.%${query}%`)
      .limit(5);
    
    if (data) {
      setSearchResults(prev => { const n = [...prev]; n[index] = data; return n; });
    }
  };

  const selectReference = (index: number, profile: any) => {
    if (profile.dui === formData.dui) {
      setError('No puedes seleccionarte a ti mismo como aval.');
      return;
    }
    const alreadySelected = foundRefs.some(ref => ref?.id === profile.id);
    if (alreadySelected) {
      setError('Ya seleccionaste a esta persona como aval.');
      return;
    }

    setFoundRefs(prev => {
      const n = [...prev];
      n[index] = profile;
      return n;
    });
    setSearchResults(prev => {
      const n = [...prev];
      n[index] = [];
      return n;
    });
    setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const cleanDui = loginDui.trim().replace(/-/g,'');
      const { data, error: fetchError } = await supabase.from('profiles').select('*').or(`dui.eq."${loginDui.trim()}",dui.eq."${cleanDui}"`).maybeSingle();
      if (fetchError) throw fetchError;
      if (!data) throw new Error("DUI no encontrado.");
      if (data.password !== loginPassword) throw new Error("Contraseña incorrecta.");
      localStorage.setItem('newbank_profile_id', data.id);
      onRegistered(data); navigate('/');
    } catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  };

  const finalRegister = async () => {
    setLoading(true); setError('');
    try {
      const duiPath = `${formData.dui}_dui.webp`;
      const selfiePath = `${formData.dui}_perfil.webp`;
      await supabase.storage.from('newBankImagesDui').upload(duiPath, base64ToBlob(files.dui!, 'image/webp'), { upsert: true });
      await supabase.storage.from('newBankImagesPerfil').upload(selfiePath, base64ToBlob(files.selfie!, 'image/webp'), { upsert: true });

      const { data: newProfile, error: profErr } = await supabase.from('profiles').insert({
        full_name: formData.fullName, 
        dui: formData.dui, 
        password: formData.dui, 
        email: formData.email, 
        phone: formData.phone,
        address: formData.address, 
        workplace: formData.workplace, 
        bank_account: formData.bankAccount,
        reliability_score: initialScore, 
        dui_url: supabase.storage.from('newBankImagesDui').getPublicUrl(duiPath).data.publicUrl,
        profile_image_url: supabase.storage.from('newBankImagesPerfil').getPublicUrl(selfiePath).data.publicUrl
      }).select().single();
      if (profErr) throw profErr;

      const refsToInsert = foundRefs.filter(ref => ref && !ref.is_invalid).map(ref => ({
        applicant_id: newProfile.id, referrer_id: ref.id, is_trustworthy: false, comments: null 
      }));
      if (refsToInsert.length > 0) await supabase.from('community_references').insert(refsToInsert);

      localStorage.setItem('newbank_profile_id', newProfile.id);
      onRegistered(newProfile); navigate('/');
    } catch (e: any) { setError(e.message || 'Error registrando.'); }
    finally { setLoading(false); }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-16 pb-32">
      <div className="bg-white rounded-[1.5rem] sm:rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden">
        <div className="bg-blue-600 p-6 sm:p-8 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-xl sm:text-3xl font-black">{isLoginMode ? 'Bienvenido' : 'Registro Comunitario'}</h2>
            <p className="opacity-80 text-[10px] sm:text-sm mt-1">
              {isLoginMode ? 'Ingresa tus credenciales' : `Paso ${step} de 5`}
            </p>
          </div>
          <button onClick={() => { setIsLoginMode(!isLoginMode); setError(''); }} className="bg-white/10 hover:bg-white/20 text-[10px] font-bold py-2 px-4 rounded-xl transition">
            {isLoginMode ? 'Crear cuenta' : 'Ya tengo cuenta'}
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {error && <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl text-xs font-bold border border-red-100">{error}</div>}

          {isLoginMode ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Número de DUI</label>
                <input type="text" placeholder="00000000-0" className="w-full px-6 py-4 rounded-2xl border border-slate-200 outline-none font-bold" value={loginDui} onChange={e => setLoginDui(e.target.value)} required />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Contraseña</label>
                <input type="password" placeholder="••••••••" className="w-full px-6 py-4 rounded-2xl border border-slate-200 outline-none font-bold" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} required />
              </div>
              <button type="submit" disabled={loading} className="w-full py-5 rounded-2xl font-black bg-blue-600 text-white shadow-xl mt-4">
                {loading ? 'Verificando...' : 'Acceder'}
              </button>
            </form>
          ) : (
            <>
              {step === 1 && (
                <div className="space-y-4">
                  <input type="text" placeholder="Nombre Completo" className="w-full px-4 py-3 rounded-xl border" value={formData.fullName} onChange={e => setFormData({...formData, fullName: e.target.value})} />
                  <input type="text" placeholder="DUI (00000000-0)" className="w-full px-4 py-3 rounded-xl border" value={formData.dui} onChange={e => setFormData({...formData, dui: e.target.value})} />
                  <input type="email" placeholder="Correo" className="w-full px-4 py-3 rounded-xl border" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
                  <input type="tel" placeholder="Teléfono" className="w-full px-4 py-3 rounded-xl border" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                  <input type="text" placeholder="Banco" className="w-full px-4 py-3 rounded-xl border" value={formData.bankName} onChange={e => setFormData({...formData, bankName: e.target.value})} />
                  <input type="text" placeholder="Cuenta" className="w-full px-4 py-3 rounded-xl border" value={formData.bankAccount} onChange={e => setFormData({...formData, bankAccount: e.target.value})} />
                  <button disabled={!isStep1Valid || loading} onClick={handleNextStep1} className={`w-full py-4 rounded-xl font-bold ${isStep1Valid && !loading ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                    {loading ? 'Verificando DUI...' : 'Siguiente'}
                  </button>
                </div>
              )}
              {step === 2 && (
                <div className="space-y-6">
                  {isCapturingDui ? (
                    <div className="space-y-4">
                      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-900">
                        <video ref={videoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
                      </div>
                      <button onClick={captureDuiPhoto} className="w-full py-4 bg-blue-600 text-white rounded-xl font-black">Tomar Fotografía</button>
                    </div>
                  ) : (
                    <div className="p-10 border-2 border-dashed border-slate-200 rounded-2xl text-center">
                      <p className="text-xs font-black text-slate-400 uppercase mb-4">Captura tu DUI</p>
                      <div className="flex gap-4 justify-center mb-4">
                        <button onClick={() => { setIsCapturingDui(true); startCamera(); }} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold">Tomar Foto con Cámara</button>
                        <input type="file" onChange={e => {
                          const f = e.target.files?.[0];
                          if(f){
                            const r = new FileReader();
                            r.onloadend = async () => setFiles(prev => ({...prev, dui: r.result as string}));
                            r.readAsDataURL(f);
                          }
                        }} className="text-[10px]" accept="image/*" />
                      </div>
                      {files.dui && <img src={files.dui} className="mt-4 h-32 mx-auto rounded shadow" alt="DUI" />}
                    </div>
                  )}
                  <div className="flex gap-4">
                    <button onClick={() => setStep(1)} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-xl font-black">Volver</button>
                    <button disabled={!files.dui} onClick={() => setStep(3)} className="flex-[2] py-4 bg-blue-600 text-white rounded-xl font-black">Siguiente: Ubicación</button>
                  </div>
                </div>
              )}
              {step === 3 && (
                <div className="space-y-6">
                   <button onClick={handleGeo} disabled={geoLoading} className="w-full bg-slate-50 border p-3 rounded-xl text-blue-600 font-black uppercase text-[10px]">📍 Obtener Ubicación</button>
                   <textarea className="w-full p-4 rounded-xl border" rows={3} value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} placeholder="Dirección residencial..." />
                   <div className="flex gap-4">
                    <button onClick={() => setStep(2)} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-xl font-black">Volver</button>
                    <button disabled={!validateAddress(formData.address)} onClick={() => setStep(4)} className="flex-[2] py-4 bg-blue-600 text-white rounded-xl font-black">Siguiente: Entrevista IA</button>
                  </div>
                </div>
              )}
              {step === 4 && (
                <div className="space-y-4 text-center">
                  <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-100">
                    <video ref={videoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
                  </div>
                  {!files.selfie ? (
                    <div className="flex gap-2">
                      <button onClick={() => setStep(3)} className="flex-1 bg-slate-100 py-3 rounded-xl font-bold">Volver</button>
                      <button onClick={startCamera} className="flex-1 bg-slate-200 py-3 rounded-xl font-bold">Encender</button>
                      <button onClick={captureSelfie} className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-black">Capturar</button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <img src={files.selfie} className="w-32 h-32 mx-auto rounded-full object-cover border-4 border-blue-600" alt="Selfie" />
                      <div className="flex gap-4">
                        <button onClick={() => { setFiles(p => ({...p, selfie: undefined})); startCamera(); }} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-xl font-black">Re-tomar</button>
                        <button onClick={() => setStep(5)} className="flex-[2] py-4 bg-blue-600 text-white rounded-xl font-black uppercase">Siguiente: Avales</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {step === 5 && (
                <div className="space-y-6">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Busca y selecciona a tus 5 avales</p>
                  <div className="space-y-4">
                    {references.map((_, i) => (
                      <div key={i} className="relative">
                        <div className="flex items-center gap-3 p-3 border rounded-2xl bg-slate-50">
                          {foundRefs[i] ? (
                            <div className="flex items-center gap-3 w-full">
                              <img src={foundRefs[i].profile_image_url || `https://ui-avatars.com/api/?name=${foundRefs[i].full_name}`} className="w-10 h-10 rounded-full border-2 border-blue-500" alt="Aval" />
                              <div className="flex-grow">
                                <p className="text-xs font-black text-slate-900">{foundRefs[i].full_name}</p>
                                <p className="text-[10px] font-bold text-blue-600">SELECCIONADO ✓</p>
                              </div>
                              <button onClick={() => setFoundRefs(prev => { const n = [...prev]; n[i] = null; return n; })} className="text-red-500 font-black text-[10px] uppercase">Quitar</button>
                            </div>
                          ) : (
                            <input 
                              type="text" 
                              placeholder={`Buscar Aval ${i+1} (Nombre o DUI)`} 
                              className="w-full bg-transparent outline-none text-sm font-bold"
                              onChange={e => searchReference(i, e.target.value)}
                            />
                          )}
                        </div>
                        
                        {!foundRefs[i] && searchResults[i] && searchResults[i].length > 0 && (
                          <div className="absolute top-full left-0 right-0 z-10 bg-white border rounded-2xl shadow-xl mt-1 overflow-hidden max-h-48 overflow-y-auto">
                            {searchResults[i].map(profile => (
                              <button 
                                key={profile.id}
                                onClick={() => selectReference(i, profile)}
                                className="w-full flex items-center gap-3 p-3 hover:bg-blue-50 transition text-left border-b last:border-0"
                              >
                                <img src={profile.profile_image_url || `https://ui-avatars.com/api/?name=${profile.full_name}`} className="w-10 h-10 rounded-full border border-slate-200" alt="Result" />
                                <div>
                                  <p className="text-xs font-bold text-slate-900">{profile.full_name}</p>
                                  <p className="text-[10px] text-slate-400">{profile.dui}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-4">
                    <button onClick={() => setStep(4)} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-xl font-black">Volver</button>
                    <button disabled={loading || foundRefs.filter(r => r?.id && !r?.is_invalid).length < 5} onClick={finalRegister} className="flex-[2] py-5 bg-blue-600 text-white rounded-2xl font-black shadow-xl">
                      {loading ? 'Sincronizando...' : 'Finalizar Registro'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      
      {!isLoginMode && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-white px-8 py-3 rounded-2xl shadow-xl border border-blue-100 flex flex-col items-center">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Score de Confianza Inicial</span>
          <div className="flex items-center gap-4">
            <div className="text-2xl font-black text-blue-600">{initialScore}/300</div>
            <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
               <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${(initialScore/300)*100}%` }}></div>
            </div>
          </div>
        </div>
      )}
      <canvas ref={canvasRef} width="640" height="480" className="hidden" />
    </div>
  );
};

export default Register;
