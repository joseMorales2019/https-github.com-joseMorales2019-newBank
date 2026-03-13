import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';

const SHARK_INTERVALS = [1, 5, 10, 15, 30, 45]; // minutes

const POSITIONS = [
  { top: '10px', left: '10px', transform: 'rotate(45deg)' }, // Top-Left
  { top: '10px', right: '10px', transform: 'rotate(-45deg)' }, // Top-Right
  { bottom: '80px', left: '10px', transform: 'rotate(135deg)' }, // Bottom-Left (above footer/score)
  { bottom: '80px', right: '10px', transform: 'rotate(-135deg)' }, // Bottom-Right
  { top: '10px', left: '50%', transform: 'translateX(-50%) rotate(90deg)' }, // Top-Center
  { bottom: '80px', left: '50%', transform: 'translateX(-50%) rotate(-90deg)' }, // Bottom-Center
  { top: '50%', left: '10px', transform: 'translateY(-50%) rotate(0deg)' }, // Left-Center
  { top: '50%', right: '10px', transform: 'translateY(-50%) rotate(180deg)' }, // Right-Center
];

const SharkEasterEgg: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [positionIndex, setPositionIndex] = useState(0);
  const [isDying, setIsDying] = useState(false);
  const [bubbles, setBubbles] = useState<{ id: number; x: number; y: number }[]>([]);

  const spawnShark = useCallback(() => {
    const randomPos = Math.floor(Math.random() * POSITIONS.length);
    setPositionIndex(randomPos);
    setIsVisible(true);
    setIsDying(false);
  }, []);

  useEffect(() => {
    const scheduleNextSpawn = () => {
      const randomMinutes = SHARK_INTERVALS[Math.floor(Math.random() * SHARK_INTERVALS.length)];
      const delay = randomMinutes * 60 * 1000;
      
      return setTimeout(() => {
        spawnShark();
      }, delay);
    };

    let timer = scheduleNextSpawn();

    return () => clearTimeout(timer);
  }, [spawnShark]);

  const handleTouch = () => {
    if (isDying) return;

    // 30% chance of dying, otherwise flee
    const shouldDie = Math.random() < 0.3;

    if (shouldDie) {
      setIsDying(true);
      // Create bubbles
      const newBubbles = Array.from({ length: 10 }).map((_, i) => ({
        id: Date.now() + i,
        x: (Math.random() - 0.5) * 40,
        y: (Math.random() - 0.5) * 40,
      }));
      setBubbles(newBubbles);

      // Hide after animation
      setTimeout(() => {
        setIsVisible(false);
        // Schedule next spawn
        const randomMinutes = SHARK_INTERVALS[Math.floor(Math.random() * SHARK_INTERVALS.length)];
        const delay = randomMinutes * 60 * 1000;
        setTimeout(spawnShark, delay);
      }, 3000);
    } else {
      // Flee to another position
      let nextPos;
      do {
        nextPos = Math.floor(Math.random() * POSITIONS.length);
      } while (nextPos === positionIndex);
      setPositionIndex(nextPos);
    }
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-[9999]">
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={isDying ? {
              y: window.innerHeight,
              rotate: 180,
              opacity: 0,
              transition: { duration: 2, ease: "easeIn" }
            } : {
              scale: 1,
              opacity: 1,
              ...POSITIONS[positionIndex],
              transition: { type: 'spring', stiffness: 260, damping: 20 }
            }}
            exit={{ scale: 0, opacity: 0 }}
            className="absolute pointer-events-auto cursor-pointer text-5xl select-none z-[9999]"
            onClick={handleTouch}
            onTouchStart={handleTouch}
            onMouseEnter={() => !isDying && Math.random() < 0.7 && handleTouch()}
            style={{ position: 'absolute' }}
          >
            <motion.span 
              role="img" 
              aria-label="shark" 
              className="inline-block"
              animate={{ 
                x: [0, 5, 0, -5, 0],
                y: [0, -2, 0, 2, 0],
              }}
              transition={{ 
                repeat: Infinity, 
                duration: 2,
                ease: "easeInOut"
              }}
            >
              🦈
            </motion.span>

            {/* Bubbles / Dollar signs */}
            {isDying && bubbles.map((bubble) => (
              <motion.span
                key={bubble.id}
                initial={{ opacity: 1, y: 0, x: bubble.x }}
                animate={{ 
                  opacity: 0, 
                  y: -200, 
                  x: bubble.x + (Math.random() - 0.5) * 100 
                }}
                transition={{ duration: 2, ease: "easeOut" }}
                className="absolute top-0 left-1/2 text-2xl text-yellow-500 font-bold"
              >
                $
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SharkEasterEgg;
