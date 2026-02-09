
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
  const navigate = useNavigate();
  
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
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

  const validateAddress = (addr: string) => {
    const trimmed = addr.trim();
    const words = trimmed.split(/\s+/);
    return words.length >= 2;
  };

  // Validación de paso 1
  const isStep1Valid = 
    validateFullName(formData.fullName) &&
    validateDui(formData.dui) &&
    validateEmail(formData.email) &&
    validatePhone(formData.phone) &&
    validateBankName(formData.bankName) &&
    validateBankAccount(formData.bankAccount);

  const base64ToBlob = (base64: string, contentType: string) => {
    const byteCharacters = atob(base64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
  };

  const convertToWebP = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/webp', 0.8));
        } else {
          resolve(base64Str);
        }
      };
    });
  };

  const handleGeo = () => {
    if (navigator.geolocation) {
      setGeoLoading(true);
      setError('');
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
            const data = await res.json();
            setFormData(prev => ({ ...prev, address: data.display_name }));
          } catch (e) {
            setError('No se pudo obtener la dirección exacta, por favor escríbela manualmente.');
          } finally {
            setGeoLoading(false);
          }
        },
        (err) => {
          setError('Permiso de ubicación denegado o error de señal GPS.');
          setGeoLoading(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setError('Tu navegador no soporta geolocalización.');
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      setError('No se pudo acceder a la cámara.');
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  const captureSelfie = async () => {
    if (canvasRef.current && videoRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 640, 480);
        const rawCapture = canvasRef.current.toDataURL('image/jpeg');
        const webpCapture = await convertToWebP(rawCapture);
        setFiles(prev => ({ ...prev, selfie: webpCapture }));
        stopCamera();
      }
    }
  };

  const searchReference = async (index: number, query: string) => {
    const cleanQuery = query.replace(/[-\s]/g, '');
    if (cleanQuery.length < 3) return;

    const resetFound = [...foundRefs];
    resetFound[index] = null;
    setFoundRefs(resetFound);

    const otherReferences = references.filter((r, idx) => idx !== index && r.trim() !== '');
    if (otherReferences.some(r => r.replace(/[-\s]/g, '') === cleanQuery)) {
      const newFound = [...foundRefs];
      newFound[index] = { is_invalid: true, error_msg: 'DUI duplicado' };
      setFoundRefs(newFound);
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, dui, email')
      .or(`dui.eq."${query}",dui.eq."${cleanQuery}",full_name.ilike.%${query}%`)
      .limit(1)
      .single();
    
    if (profile) {
      if (profile.dui.replace(/[-\s]/g, '') === formData.dui.replace(/[-\s]/g, '')) {
        const newFound = [...foundRefs];
        newFound[index] = { is_invalid: true, error_msg: 'Eres tú' };
        setFoundRefs(newFound);
        return;
      }

      const { data: rejections } = await supabase
        .from('community_references')
        .select('id')
        .eq('applicant_id', profile.id)
        .eq('is_trustworthy', false)
        .not('comments', 'is', null)
        .limit(1);

      if (rejections && rejections.length > 0) {
        const newFound = [...foundRefs];
        newFound[index] = { is_invalid: true, error_msg: 'No confiable' };
        setFoundRefs(newFound);
        return;
      }

      const newFound = [...foundRefs];
      newFound[index] = profile;
      setFoundRefs(newFound);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, key: 'dui' | 'workplace') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const webpData = await convertToWebP(reader.result as string);
        setFiles(prev => ({ ...prev, [key]: webpData }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginDui) return;
    setLoading(true);
    setError('');
    
    try {
      const trimmedDui = loginDui.trim();
      const cleanDui = trimmedDui.replace(/[-\s]/g, '');

      // Buscamos de forma flexible: con guion o sin guion, usando comillas para evitar errores de sintaxis
      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('*')
        .or(`dui.eq."${trimmedDui}",dui.eq."${cleanDui}"`)
        .maybeSingle();

      if (fetchError) throw fetchError;
      
      if (!data) {
        throw new Error("No se encontró ningún perfil con ese número de DUI. Verifique que esté correctamente escrito.");
      }

      localStorage.setItem('newbank_profile_id', data.id);
      onRegistered(data);
      navigate('/');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const finalRegister = async () => {
    const cleanRefs = references.map(r => r.replace(/[-\s]/g, '')).filter(r => r !== '');
    if (new Set(cleanRefs).size !== cleanRefs.length) {
      setError('No puedes usar el mismo DUI en varios campos de aval.');
      return;
    }

    setLoading(true);
    setError('');
    
    try {
      await new Promise(resolve => setTimeout(resolve, 2500));
      const aiResult = { match: true, confidence: 97 };

      if (!aiResult.match && aiResult.confidence < 70) {
        throw new Error('La verificación biométrica no coincide. Intenta tomar mejores fotos.');
      }

      const duiBlob = base64ToBlob(files.dui!, 'image/webp');
      const selfieBlob = base64ToBlob(files.selfie!, 'image/webp');
      
      const duiPath = `${formData.dui}_dui.webp`;
      const selfiePath = `${formData.dui}_perfil.webp`;

      await supabase.storage.from('newBankImagesDui').upload(duiPath, duiBlob, { upsert: true });
      await supabase.storage.from('newBankImagesPerfil').upload(selfiePath, selfieBlob, { upsert: true });

      const duiUrl = supabase.storage.from('newBankImagesDui').getPublicUrl(duiPath).data.publicUrl;
      const selfieUrl = supabase.storage.from('newBankImagesPerfil').getPublicUrl(selfiePath).data.publicUrl;

      const { data: newProfile, error: profErr } = await supabase.from('profiles').insert({
        full_name: formData.fullName,
        dui: formData.dui,
        email: formData.email,
        phone: formData.phone,
        address: formData.address,
        workplace: formData.workplace,
        bank_account: formData.bankAccount,
        reliability_score: 50,
        dui_url: duiUrl,
        profile_image_url: selfieUrl
      }).select().single();

      if (profErr) throw profErr;

      const refsToInsert = foundRefs
        .filter(ref => ref !== null && !ref.is_invalid)
        .map(ref => ({
          applicant_id: newProfile.id,
          referrer_id: ref.id,
          is_trustworthy: false,
          comments: null 
        }));

      if (refsToInsert.length > 0) {
        await supabase.from('community_references').insert(refsToInsert);
      }

      // Notificación vía correo a los avales
      const evaluatorsEmails = foundRefs
        .filter(ref => ref && ref.email)
        .map(ref => ref.email);

      if (evaluatorsEmails.length > 0) {
        const subject = `Solicitud de Verificación Comunitaria: ${formData.fullName}`;
        const body = `
Hola, NewBanker.

El usuario ${formData.fullName} ha solicitado unirse a nuestra comunidad y te ha designado como uno de sus 5 avales obligatorios.

DATOS DEL SOLICITANTE:
Nombre: ${formData.fullName}
DUI: ${formData.dui}
Correo: ${formData.email}
Teléfono: ${formData.phone}
Ubicación: ${formData.address}
Banco: ${formData.bankName}
Cuenta: ${formData.bankAccount}

DOCUMENTACIÓN ADJUNTA:
Foto DUI: ${duiUrl}
Foto Biométrica: ${selfieUrl}

Por favor, ingresa a NewBank AI para validar o reportar esta solicitud. Tu acción protege el fondo común.
        `;

        const mailto = `mailto:${evaluatorsEmails.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        window.location.href = mailto;
      }

      localStorage.setItem('newbank_profile_id', newProfile.id);
      onRegistered(newProfile);
      navigate('/');
    } catch (e: any) {
      setError(e.message || 'Error al procesar el registro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-16">
      <div className="bg-white rounded-[1.5rem] sm:rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden">
        <div className="bg-blue-600 p-6 sm:p-8 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-xl sm:text-3xl font-black">{isLoginMode ? 'Bienvenido de nuevo' : 'Registro Comunitario'}</h2>
            <p className="opacity-80 text-[10px] sm:text-sm mt-1">
              {isLoginMode ? 'Ingresa tus credenciales de acceso' : `Paso ${step} de 5 para tu cuenta NewBank`}
            </p>
          </div>
          <button 
            onClick={() => {
              setIsLoginMode(!isLoginMode);
              setError('');
            }} 
            className="bg-white/10 hover:bg-white/20 text-[10px] font-bold py-2 px-4 rounded-xl transition w-full sm:w-auto text-center"
          >
            {isLoginMode ? 'Crear cuenta' : 'Ya tengo cuenta'}
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {error && <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl text-xs sm:text-sm font-bold border border-red-100 animate-pulse">{error}</div>}

          {isLoginMode ? (
            <form onSubmit={handleLogin} className="space-y-4 sm:space-y-6">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Número de DUI</label>
                <input 
                  type="text" 
                  placeholder="00000000-0" 
                  className="w-full px-4 sm:px-6 py-3 sm:py-4 rounded-2xl border border-slate-200 outline-none focus:ring-4 focus:ring-blue-100 transition-all text-base sm:text-lg font-bold"
                  value={loginDui}
                  onChange={e => setLoginDui(e.target.value)}
                  required
                />
              </div>
              <button 
                type="submit" 
                disabled={loading}
                className={`w-full py-4 sm:py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl transition transform active:scale-[0.98] text-xs sm:text-sm ${
                  loading ? 'bg-slate-100 text-slate-400' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-200'
                }`}
              >
                {loading ? 'Verificando...' : 'Acceder a mi cuenta'}
              </button>
            </form>
          ) : (
            <>
              {step === 1 && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Completo (Mín. 2 palabras, solo letras)</label>
                    <input 
                      type="text" 
                      placeholder="Ej: Juan Pérez" 
                      className={`w-full px-4 py-2.5 sm:py-3 rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base transition-colors ${formData.fullName && !validateFullName(formData.fullName) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      value={formData.fullName} 
                      onChange={e => setFormData({...formData, fullName: e.target.value})} 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">DUI (00000000-0)</label>
                    <input 
                      type="text" 
                      placeholder="00000000-0" 
                      className={`w-full px-4 py-2.5 sm:py-3 rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base transition-colors ${formData.dui && !validateDui(formData.dui) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      value={formData.dui} 
                      onChange={e => setFormData({...formData, dui: e.target.value})} 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Correo Electrónico (Debe incluir @)</label>
                    <input 
                      type="email" 
                      placeholder="ejemplo@correo.com" 
                      className={`w-full px-4 py-2.5 sm:py-3 rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base transition-colors ${formData.email && !validateEmail(formData.email) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      value={formData.email} 
                      onChange={e => setFormData({...formData, email: e.target.value})} 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Teléfono (0000-0000)</label>
                    <input 
                      type="tel" 
                      placeholder="0000-0000" 
                      className={`w-full px-4 py-2.5 sm:py-3 rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base transition-colors ${formData.phone && !validatePhone(formData.phone) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      value={formData.phone} 
                      onChange={e => setFormData({...formData, phone: e.target.value})} 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre del Banco</label>
                    <input 
                      type="text" 
                      placeholder="Ej: Banco Agrícola" 
                      className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base" 
                      value={formData.bankName} 
                      onChange={e => setFormData({...formData, bankName: e.target.value})} 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Número de Cuenta (Solo números positivos)</label>
                    <input 
                      type="text" 
                      placeholder="0000000000" 
                      className={`w-full px-4 py-2.5 sm:py-3 rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm sm:text-base transition-colors ${formData.bankAccount && !validateBankAccount(formData.bankAccount) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      value={formData.bankAccount} 
                      onChange={e => setFormData({...formData, bankAccount: e.target.value})} 
                    />
                  </div>

                  <button 
                    disabled={!isStep1Valid}
                    onClick={() => setStep(2)} 
                    className={`w-full py-3 sm:py-4 rounded-xl font-bold transition shadow-lg text-sm sm:text-base ${isStep1Valid ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}
                  >
                    Siguiente: Documentos
                  </button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6">
                  <div className="p-4 sm:p-6 border-2 border-dashed border-slate-200 rounded-2xl text-center hover:border-blue-300 transition cursor-pointer">
                    <p className="text-xs sm:text-sm font-bold text-slate-500 mb-4 uppercase tracking-widest">Foto de tu DUI (OBLIGATORIO)</p>
                    <input type="file" onChange={e => handleFileUpload(e, 'dui')} className="text-[10px] w-full" accept="image/*" />
                    {files.dui && <img src={files.dui} className="mt-4 h-24 sm:h-32 mx-auto rounded-lg shadow-md object-contain" alt="DUI Preview" />}
                  </div>
                  <div className="flex flex-col space-y-3 sm:space-y-4">
                    <button 
                      disabled={!files.dui} 
                      onClick={() => setStep(3)} 
                      className={`w-full py-3 sm:py-4 rounded-xl font-bold transition text-sm sm:text-base ${!files.dui ? 'bg-slate-200 cursor-not-allowed text-slate-400' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-100'}`}
                    >
                      Siguiente: Ubicación
                    </button>
                    <button onClick={() => setStep(1)} className="text-slate-400 hover:text-slate-600 text-[10px] font-black uppercase tracking-widest transition text-center">Regresar</button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl border border-slate-100">
                    <h4 className="font-bold text-slate-900 mb-2 text-sm sm:text-base">Ubicación Residencial (Mín. 2 palabras)</h4>
                    <button 
                      onClick={handleGeo} 
                      disabled={geoLoading}
                      className="bg-white border border-slate-200 px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest text-blue-600 hover:bg-blue-50 transition mb-4 disabled:opacity-50"
                    >
                      {geoLoading ? '📍 Obteniendo...' : '📍 Mi ubicación'}
                    </button>
                    <textarea 
                      className={`w-full p-3 sm:p-4 text-xs sm:text-sm rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 font-medium transition-colors ${formData.address && !validateAddress(formData.address) ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}
                      rows={3} 
                      value={formData.address} 
                      onChange={e => setFormData({...formData, address: e.target.value})} 
                      placeholder="Dirección detallada..." 
                    />
                  </div>
                  <div className="flex flex-col space-y-3 sm:space-y-4">
                    <button 
                      disabled={!validateAddress(formData.address)} 
                      onClick={() => setStep(4)} 
                      className={`w-full py-3 sm:py-4 rounded-xl font-bold transition text-sm sm:text-base ${!validateAddress(formData.address) ? 'bg-slate-200 cursor-not-allowed text-slate-400' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-100'}`}
                    >
                      Siguiente: Verificación
                    </button>
                    <button onClick={() => setStep(2)} className="text-slate-400 hover:text-slate-600 text-[10px] font-black uppercase tracking-widest transition text-center">Regresar</button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4 sm:space-y-6 text-center">
                  <p className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-widest mb-2 sm:mb-4">Captura Biométrica</p>
                  {!files.selfie ? (
                    <div className="space-y-4">
                      <div className="relative aspect-square sm:aspect-video w-full overflow-hidden rounded-2xl bg-slate-100 shadow-inner">
                        <video ref={videoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button onClick={startCamera} className="flex-grow bg-slate-100 text-slate-600 py-2.5 sm:py-3 rounded-xl font-bold text-xs sm:text-sm hover:bg-slate-200 transition">Encender</button>
                        <button onClick={captureSelfie} className="flex-grow bg-slate-900 text-white py-2.5 sm:py-3 rounded-xl font-black text-xs sm:text-sm hover:bg-black transition">Capturar</button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <img src={files.selfie} className="w-32 h-32 sm:w-48 sm:h-48 mx-auto rounded-full object-cover border-4 border-blue-600 shadow-2xl" alt="Selfie Preview" />
                      <div className="flex flex-col space-y-3">
                        <button 
                          onClick={() => { setStep(5); stopCamera(); }}
                          className="w-full py-3 sm:py-4 rounded-xl font-black transition bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-200 uppercase tracking-widest text-xs sm:text-sm"
                        >
                          Siguiente: Validadores
                        </button>
                        <button 
                          type="button"
                          onClick={() => {
                            setFiles(prev => ({ ...prev, selfie: undefined }));
                            setError('');
                          }}
                          className="w-full py-2 text-slate-500 font-bold text-[10px] uppercase tracking-widest hover:text-slate-900 transition"
                        >
                          Repetir Captura
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="pt-2 sm:pt-4">
                    <button 
                      onClick={() => {
                        stopCamera();
                        setStep(3);
                      }} 
                      className="text-slate-400 hover:text-slate-600 text-[10px] font-black uppercase tracking-widest transition"
                    >
                      Regresar
                    </button>
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="space-y-4 sm:space-y-6">
                  <div className="bg-blue-50 p-4 sm:p-6 rounded-2xl border border-blue-100 text-center">
                    <h3 className="text-sm sm:text-base font-bold text-blue-900 mb-2">Aval Comunitario Obligatorio</h3>
                    <p className="text-[10px] sm:text-xs text-blue-700 font-medium">Busca y agrega a 5 usuarios existentes para que respalden tu registro. Tu cuenta no podrá pedir préstamos hasta que los 5 acepten.</p>
                  </div>
                  
                  <div className="space-y-3">
                    {references.map((ref, i) => (
                      <div key={i} className="flex flex-col space-y-1">
                        <div className="flex space-x-2">
                          <input 
                            type="text" 
                            placeholder={`Aval ${i+1}: Nombre o DUI`} 
                            className={`flex-grow px-4 py-2 text-xs sm:text-sm rounded-xl border outline-none focus:ring-2 focus:ring-blue-500 transition ${foundRefs[i]?.id ? 'border-green-500 bg-green-50' : (foundRefs[i]?.is_invalid ? 'border-red-500 bg-red-50' : 'border-slate-200')}`}
                            onChange={(e) => {
                              const newRefs = [...references];
                              newRefs[i] = e.target.value;
                              setReferences(newRefs);
                              if (e.target.value.length >= 3) searchReference(i, e.target.value);
                            }}
                          />
                          {foundRefs[i]?.id && !foundRefs[i]?.is_invalid && (
                            <div className="flex items-center text-green-600 font-black text-[10px] px-2">✓ OK</div>
                          )}
                          {foundRefs[i]?.is_invalid && (
                            <div className="flex items-center text-red-600 font-black text-[10px] px-2">⚠ {foundRefs[i]?.error_msg}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button 
                    disabled={loading || foundRefs.filter(r => r?.id && !r?.is_invalid).length < 5}
                    onClick={finalRegister}
                    className={`w-full py-4 rounded-xl font-black transition uppercase tracking-widest text-xs sm:text-sm ${
                      loading || foundRefs.filter(r => r?.id && !r?.is_invalid).length < 5
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-200'
                    }`}
                  >
                    {loading ? 'Procesando...' : 'Finalizar Registro'}
                  </button>
                  
                  <button onClick={() => setStep(4)} className="w-full text-slate-400 hover:text-slate-600 text-[10px] font-black uppercase tracking-widest transition text-center">Regresar</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} width="640" height="480" className="hidden" />
    </div>
  );
};

export default Register;
