import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface GalaxyGiftAnimationProps {
  isVisible: boolean;
  onComplete: () => void;
}

export const GalaxyGiftAnimation: React.FC<GalaxyGiftAnimationProps> = ({ isVisible, onComplete }) => {
  const [currentFrame, setCurrentFrame] = useState(0);
  const totalFrames = 50;
  const frameInterval = 60; // ms per frame (~16fps)
  const baseUrl = "https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoRegaloGalaxia/video%20galaxia%20regalos_";

  useEffect(() => {
    if (!isVisible) {
      setCurrentFrame(0);
      return;
    }

    let frame = 0;
    const interval = setInterval(() => {
      frame++;
      if (frame >= totalFrames) {
        clearInterval(interval);
        setTimeout(() => {
          onComplete();
        }, 500); // Wait a bit at the end
      } else {
        setCurrentFrame(frame);
      }
    }, frameInterval);

    return () => clearInterval(interval);
  }, [isVisible, onComplete]);

  // Preload images
  useEffect(() => {
    for (let i = 0; i < totalFrames; i++) {
      const img = new Image();
      img.src = `${baseUrl}${String(i).padStart(3, '0')}.jpg`;
    }
  }, []);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none bg-black/10 backdrop-blur-[1px]"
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
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
