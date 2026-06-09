import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface GalaxyGiftAnimationProps {
  isVisible: boolean;
  onComplete: () => void;
}

export const NAMES: string[] = [];

interface GalaxyGiftAnimationProps {
  isVisible: boolean;
  onComplete: () => void;
  targetName?: string;
}

export const GalaxyGiftAnimation: React.FC<GalaxyGiftAnimationProps> = ({ isVisible, onComplete, targetName }) => {
  const [currentFrame, setCurrentFrame] = useState(0);
  const [currentNameIndex, setCurrentNameIndex] = useState(0);
  const totalFrames = 50;
  const frameInterval = 60; // ms per frame (~16fps)
  const baseUrl = "https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoRegaloGalaxia/video%20galaxia%20regalos_";

  useEffect(() => {
    if (!isVisible) {
      setCurrentFrame(0);
      setCurrentNameIndex(0);
      return;
    }

    // Set custom name index if targetName is provided
    if (targetName) {
      const idx = NAMES.findIndex(n => n.toLowerCase().includes(targetName.toLowerCase()));
      if (idx !== -1) {
        setCurrentNameIndex(idx);
      }
    }

    const interval = setInterval(() => {
      setCurrentFrame(prev => {
        if (prev >= totalFrames - 1) {
          // If we have a targetName, we might only want to cycle a few or just end
          if (targetName) {
             clearInterval(interval);
             setTimeout(onComplete, 2000); // Give it time to display
             return 0;
          }

          setCurrentNameIndex(nameIdx => {
            if (nameIdx >= NAMES.length - 1) {
              clearInterval(interval);
              setTimeout(onComplete, 500);
              return nameIdx;
            }
            return nameIdx + 1;
          });
          return 0;
        }
        return prev + 1;
      });
    }, frameInterval);

    return () => clearInterval(interval);
  }, [isVisible, onComplete, targetName]);

  // Preload images
  useEffect(() => {
    for (let i = 0; i < totalFrames; i++) {
      const img = new Image();
      img.src = `${baseUrl}${String(i).padStart(3, '0')}.jpg`;
    }
  }, []);

  // Play natural audio greeting automatically using Web Speech API (TTS) in Spanish
  useEffect(() => {
    if (isVisible) {
      const name = targetName || NAMES[currentNameIndex];
      if (name && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel(); // clear previous speech
        const utterance = new SpeechSynthesisUtterance(`¡Saludos, ${name}!`);
        utterance.lang = 'es-ES';
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
      }
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [isVisible, currentNameIndex, targetName]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none"
        >
          <div 
            className="relative w-[600px] h-[350px] flex items-center justify-center transition-all duration-700"
            style={{ 
              perspective: '1000px',
              transform: 'rotateX(25deg) rotateY(-5deg) translateY(-20px)'
            }}
          >
            {/* Multiple layers of Intense Elliptical Glow for "TikTok Style" realistic effect */}
            <div className="absolute inset-0 rounded-[100%] bg-white/30 blur-[110px] animate-pulse" />
            <div className="absolute inset-[-20%] rounded-[100%] bg-indigo-500/20 blur-[140px]" />
            <div className="absolute inset-[-10%] rounded-[100%] bg-pink-500/15 blur-[160px]" />
            
            {/* Pronounced white elliptical border blur */}
            <div className="absolute inset-2 rounded-[100%] border-[25px] border-white/15 blur-[40px]" />
            
            <div className="relative w-full h-full rounded-[100%] overflow-hidden flex items-center justify-center">
              <img
                src={`${baseUrl}${String(currentFrame).padStart(3, '0')}.jpg`}
                alt="Galaxy Gift Animation"
                className="w-full h-full object-cover mix-blend-screen scale-[1.35] z-10"
              />
            </div>

            {/* Colorful "Saludos!" Text Overlay */}
            <div className="absolute z-20 pointer-events-none select-none flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentNameIndex}
                  initial={{ opacity: 0, y: 40, scale: 0.3 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -40, scale: 1.5, transition: { duration: 0.2 } }}
                  transition={{ 
                    type: "spring", 
                    stiffness: 150, 
                    damping: 12
                  }}
                  className="flex flex-col items-center"
                >
                  <span className="text-5xl sm:text-7xl font-black italic tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-yellow-300 via-pink-400 to-indigo-400 drop-shadow-[0_10px_10px_rgba(0,0,0,0.5)] whitespace-nowrap">
                    Saludos!
                  </span>
                  <span className="mt-4 px-8 py-3 bg-slate-800/80 backdrop-blur-md rounded-[2rem] border-2 border-green-400/50 text-white text-4xl sm:text-6xl font-black italic tracking-tighter shadow-[0_0_30px_rgba(74,222,128,0.3)] whitespace-nowrap">
                    {targetName || NAMES[currentNameIndex]}
                  </span>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
