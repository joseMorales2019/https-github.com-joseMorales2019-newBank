import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../supabase';

const WompiWidget = React.memo(({ urlPago }: { urlPago: string }) => {
  const handlePay = () => {
    const width = 600;
    const height = 800;
    const left = (window.screen.width / 2) - (width / 2);
    const top = (window.screen.height / 2) - (height / 2);
    
    const paymentWindow = window.open(
      urlPago,
      'WompiPayment',
      `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,resizable=yes`
    );

    if (!paymentWindow) {
      alert("Por favor, permite las ventanas emergentes en tu navegador para continuar con el pago.");
    }
  };

  return (
    <div className="w-full flex justify-center py-2">
      <button 
        onClick={handlePay}
        className="bg-[#592c82] hover:bg-[#4a246d] text-white font-black py-3 px-8 rounded-xl shadow-lg transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2 uppercase tracking-tight text-[10px] sm:text-xs"
      >
        <span className="text-base sm:text-xl">💳</span> Recargar
      </button>
    </div>
  );
});

const SYMBOLS = ['🪙', '🧪', '🍓', '🎁', '💎', '🍀', '🧲', '7️⃣', '🍇', '🏆', '💣', '🍒'];
const REEL_LENGTH = 20;

const PAYTABLE: Record<string, Record<number, number>> = {
  '🪙': { 3: 5, 4: 20, 5: 100 },
  '🍒': { 3: 8, 4: 30, 5: 150 },
  '🍇': { 3: 10, 4: 40, 5: 200 },
  '7️⃣': { 3: 15, 4: 60, 5: 300 },
  '🧪': { 3: 20, 4: 80, 5: 400 },
  '🎁': { 3: 25, 4: 100, 5: 500 },
  '🧲': { 3: 30, 4: 120, 5: 600 },
  '🍀': { 3: 40, 4: 150, 5: 0 }, // Scatter
  '🍓': { 3: 50, 4: 200, 5: 800 },
  '🏆': { 3: 100, 4: 500, 5: 5000 },
};

const PAYLINES = [
  [1, 1, 1, 1, 1], // 1
  [0, 0, 0, 0, 0], // 2
  [2, 2, 2, 2, 2], // 3
  [0, 1, 2, 1, 0], // 4
  [2, 1, 0, 1, 2], // 5
  [0, 0, 1, 2, 2], // 6
  [2, 2, 1, 0, 0], // 7
  [1, 2, 2, 2, 1], // 8
  [1, 0, 0, 0, 1], // 9
  [0, 1, 1, 1, 0], // 10
  [2, 1, 1, 1, 2], // 11
  [0, 1, 0, 1, 0], // 12
  [2, 1, 2, 1, 2], // 13
  [1, 0, 1, 0, 1], // 14
  [1, 2, 1, 2, 1], // 15
  [0, 0, 1, 0, 0], // 16
  [2, 2, 1, 2, 2], // 17
  [0, 2, 0, 2, 0], // 18
  [2, 0, 2, 0, 2], // 19
  [1, 1, 0, 1, 1], // 20
];

const Games: React.FC<{ user: any }> = ({ user }) => {
  const [profile, setProfile] = useState<any>(null);
  const [spinning, setSpinning] = useState(false);
  const [reels, setReels] = useState<string[][]>([
    ['🪙', '🍓', '💎'],
    ['🧪', '🎁', '🍀'],
    ['🍓', '💎', '🧲'],
    ['🎁', '🍀', '7️⃣'],
    ['💎', '🧲', '🍇']
  ]);
  const [winAmount, setWinAmount] = useState(0);
  const [message, setMessage] = useState('');
  const [totalBet, setTotalBet] = useState(5);
  const [autoSpins, setAutoSpins] = useState(0);
  const [freeSpins, setFreeSpins] = useState(0);
  const [showPaytable, setShowPaytable] = useState(false);
  const [winningLines, setWinningLines] = useState<number[]>([]);
  const [winningPositions, setWinningPositions] = useState<{col: number, row: number, amount?: number, isBomb?: boolean, text?: string}[]>([]);
  const [machineBalance, setMachineBalance] = useState(100000);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('newbank_sound_enabled');
    return saved === null ? true : saved === 'true';
  });
  const [showWinEffect, setShowWinEffect] = useState(false);
  const [showLossEffect, setShowLossEffect] = useState(false);
  const [showQuickRecharge, setShowQuickRecharge] = useState(false);
  const [notification, setNotification] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [diamondFrame, setDiamondFrame] = useState(0);
  const [showBurst, setShowBurst] = useState(false);
  const [burstFrame, setBurstFrame] = useState(0);
  const [displayDiamonds, setDisplayDiamonds] = useState(0);
  const displayDiamondsRef = useRef(0);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const winSoundRef = useRef<HTMLAudioElement | null>(null);

  const [isMachineBusy, setIsMachineBusy] = useState(false);
  const [busyUserName, setBusyUserName] = useState('');

  const betPerLine = totalBet / 20;

  // Heartbeat to keep the machine locked
  useEffect(() => {
    if (!user) return;

    const updateHeartbeat = async () => {
      // Try to claim or update heartbeat
      const now = new Date().toISOString();
      
      // First, check if someone else has it
      const { data: currentState } = await supabase
        .from('game_machine_state')
        .select('active_user_id, last_heartbeat_at, profiles(full_name)')
        .eq('id', 1)
        .single();

      const fifteenSecondsAgo = new Date(Date.now() - 15000);
      const isLockedByOther = currentState?.active_user_id && 
                             currentState.active_user_id !== user.id && 
                             new Date(currentState.last_heartbeat_at) > fifteenSecondsAgo;

      if (isLockedByOther) {
        setIsMachineBusy(true);
        setBusyUserName((currentState.profiles as any)?.[0]?.full_name || 'Otro jugador');
        return;
      }

      setIsMachineBusy(false);
      // Claim or refresh
      await supabase
        .from('game_machine_state')
        .update({ 
          active_user_id: user.id, 
          last_heartbeat_at: now 
        })
        .eq('id', 1);
    };

    updateHeartbeat();
    const interval = setInterval(updateHeartbeat, 5000);

    return () => {
      clearInterval(interval);
      // Release machine on unmount
      supabase
        .from('game_machine_state')
        .update({ active_user_id: null })
        .eq('id', 1)
        .then();
    };
  }, [user.id]);

  useEffect(() => {
    if (profile?.store_diamonds !== undefined) {
      if (!showBurst) {
        setDisplayDiamonds(profile.store_diamonds);
      }
    }
  }, [profile?.store_diamonds, showBurst]);

  useEffect(() => {
    displayDiamondsRef.current = displayDiamonds;
  }, [displayDiamonds]);

  useEffect(() => {
    const timer = setInterval(() => {
      setDiamondFrame(prev => (prev >= 61 ? 0 : prev + 1));
    }, 40);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let timer: any;
    if (showBurst) {
      timer = setInterval(() => {
        setBurstFrame(prev => (prev >= 61 ? 0 : prev + 1));
      }, 20);
    }
    return () => clearInterval(timer);
  }, [showBurst]);

  useEffect(() => {
    // Listener for Wompi notifications
    const handleWompiMessage = async (event: MessageEvent) => {
      if (event.origin !== "https://pagos.wompi.sv") return;

      const data = event.data;
      const diamondId = "0c791599-d163-4cde-b410-1865c1d7e04b";
      const diamond20Id = "bcc4870c-7acc-40f6-ac40-b27b782e64a5";
      
      if (data && (data.IdIntentoPago === diamondId || data.IdIntentoPago === diamond20Id)) {
        if (data.ResultadoTransaccion === "ExitosaAprobada") {
          setShowBurst(true);
          setNotification({ msg: `¡Recarga Exitosa! Diamantes acreditados.`, type: 'success' });
          setShowQuickRecharge(false);
          
          const amount = data.IdIntentoPago === diamondId ? 100 : 20;
          const startValue = displayDiamondsRef.current;
          const endValue = startValue + amount;
          const duration = 3000;
          const startTime = performance.now();

          const animateCounter = (currentTime: number) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 4);
            const current = Math.floor(startValue + (endValue - startValue) * ease);
            setDisplayDiamonds(current);

            if (progress < 1) {
              requestAnimationFrame(animateCounter);
            } else {
              setTimeout(() => {
                setShowBurst(false);
                setNotification(null);
              }, 2000);
            }
          };
          requestAnimationFrame(animateCounter);
        } else if (data.ResultadoTransaccion === "Rechazada" || data.ResultadoTransaccion === "Denegada" || data.ResultadoTransaccion === "Error") {
          setNotification({ msg: "La transacción ha sido denegada o ha ocurrido un error.", type: 'error' });
          setTimeout(() => setNotification(null), 5000);
        }
      }
    };

    window.addEventListener('message', handleWompiMessage);
    return () => window.removeEventListener('message', handleWompiMessage);
  }, []);

  useEffect(() => {
    // Initialize win sound
    const winAudio = new Audio('https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/NewBankSonidoCasinoDos/mixkit-casino-winning-reward-1983.wav');
    winSoundRef.current = winAudio;

    return () => {
      if (winSoundRef.current) {
        winSoundRef.current.pause();
      }
      winSoundRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!soundEnabled) {
      if (winSoundRef.current) {
        winSoundRef.current.pause();
        winSoundRef.current.currentTime = 0;
      }
    }
  }, [soundEnabled]);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (data) setProfile(data);
    };
    fetchProfile();

    const fetchMachineBalance = async () => {
      const { data } = await supabase.from('game_machine_state').select('available_diamonds').eq('id', 1).single();
      if (data) setMachineBalance(data.available_diamonds);
    };
    fetchMachineBalance();

    const channel = supabase.channel('machine_balance_changes')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_machine_state' }, (payload) => {
        setMachineBalance(payload.new.available_diamonds);
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.id]);

  useEffect(() => {
    if (autoSpins > 0 && !spinning) {
      const timer = setTimeout(() => {
        spin();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [autoSpins, spinning]);

  const changeBet = (delta: number) => {
    if (spinning) return;
    const steps = [5, 10, 20, 40, 100, 200];
    const currentIndex = steps.indexOf(totalBet);
    let nextIndex = currentIndex + delta;
    if (nextIndex < 0) nextIndex = 0;
    if (nextIndex >= steps.length) nextIndex = steps.length - 1;
    
    const nextBet = steps[nextIndex];
    if (nextBet > (profile?.store_diamonds || 0)) {
      setShowQuickRecharge(true);
      return;
    }
    setTotalBet(nextBet);
  };

  const spin = async () => {
    if (!profile || spinning) return;
    
    const isFreeSpin = freeSpins > 0;
    if (!isFreeSpin && profile.store_diamonds < totalBet) {
      setMessage('¡Saldo insuficiente!');
      setAutoSpins(0);
      setShowQuickRecharge(true);
      return;
    }

    setSpinning(true);
    setWinAmount(0);
    setMessage('');
    setWinningLines([]);
    setWinningPositions([]);

    const initialBalance = profile.store_diamonds;
    let newDiamonds = profile.store_diamonds;
    if (!isFreeSpin) {
      newDiamonds -= totalBet;
      setProfile({ ...profile, store_diamonds: newDiamonds });
      await supabase.from('profiles').update({ store_diamonds: newDiamonds }).eq('id', user.id);
      
      const newMachineBalance = machineBalance + totalBet;
      setMachineBalance(newMachineBalance);
      await supabase.from('game_machine_state').update({ available_diamonds: newMachineBalance }).eq('id', 1);
    } else {
      setFreeSpins(prev => prev - 1);
    }

    if (autoSpins > 0 && !isFreeSpin) {
      setAutoSpins(prev => prev - 1);
    }

    const newReels = Array(5).fill(null).map(() => 
      Array(3).fill(null).map(() => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)])
    );

    const spinDuration = 2000;
    
    let spinInterval = setInterval(() => {
      setReels(Array(5).fill(null).map(() => 
        Array(3).fill(null).map(() => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)])
      ));
    }, 100);

    setTimeout(() => {
      clearInterval(spinInterval);
      setReels(newReels);
      checkWin(newReels, newDiamonds, initialBalance);
      setSpinning(false);
    }, spinDuration);
  };

  const checkWin = async (finalReels: string[][], currentDiamonds: number, initialBalance: number) => {
    // Check for bomb
    let hasBomb = false;
    let scatterCount = 0;
    const newWinningPositions: { col: number, row: number, amount?: number, isBomb?: boolean, text?: string }[] = [];

    for (let col = 0; col < 5; col++) {
      for (let row = 0; row < 3; row++) {
        if (finalReels[col][row] === '💣') hasBomb = true;
        if (finalReels[col][row] === '🍀') scatterCount++;
      }
    }

    if (hasBomb) {
      setMessage('¡BOMBA! Perdiste las ganancias del giro.');
      for (let col = 0; col < 5; col++) {
        for (let row = 0; row < 3; row++) {
          if (finalReels[col][row] === '💣') {
            newWinningPositions.push({ col, row, isBomb: true, text: 'BOMBA' });
          }
        }
      }
      setWinningPositions(newWinningPositions);
      return;
    }

    if (scatterCount >= 3) {
      const newFreeSpins = 10 + (scatterCount - 3);
      setFreeSpins(prev => prev + newFreeSpins);
      setMessage(`¡${newFreeSpins} GIROS GRATIS!`);
      
      // Highlight scatters
      for (let col = 0; col < 5; col++) {
        for (let row = 0; row < 3; row++) {
          if (finalReels[col][row] === '🍀') {
            newWinningPositions.push({ col, row, text: 'GRATIS' });
          }
        }
      }
    }

    let totalWin = 0;
    const linesWon: number[] = [];

    PAYLINES.forEach((line, lineIdx) => {
      const lineSymbols = line.map((row, col) => finalReels[col][row]);
      
      let matchCount = 1;
      let firstSymbol = lineSymbols[0];
      
      // Handle wildcard at start
      if (firstSymbol === '💎') {
        const nextNonWild = lineSymbols.find(s => s !== '💎');
        firstSymbol = nextNonWild || '🏆'; // If all wilds, treat as top symbol
      }

      for (let i = 1; i < 5; i++) {
        if (lineSymbols[i] === firstSymbol || lineSymbols[i] === '💎') {
          matchCount++;
        } else {
          break;
        }
      }

      if (matchCount >= 3 && PAYTABLE[firstSymbol]) {
        const multiplier = PAYTABLE[firstSymbol][matchCount] || 0;
        if (multiplier > 0) {
          const lineWin = multiplier * betPerLine;
          totalWin += lineWin;
          linesWon.push(lineIdx);
          
          for (let i = 0; i < matchCount; i++) {
            const existing = newWinningPositions.find(p => p.col === i && p.row === line[i]);
            if (existing) {
              existing.amount = (existing.amount || 0) + lineWin;
            } else {
              newWinningPositions.push({ col: i, row: line[i], amount: lineWin });
            }
          }
        }
      }
    });

    // CAP WINNINGS TO 25% OF MACHINE BALANCE
    const maxAllowedWin = machineBalance * 0.25;
    if (totalWin > maxAllowedWin) {
      totalWin = Math.floor(maxAllowedWin);
    }

    // NEW CAP: Win <= 25% of User's starting balance for this spin
    const userBalanceCap = initialBalance * 0.25;
    if (totalWin > userBalanceCap) {
      totalWin = Math.floor(userBalanceCap);
    }

    if (totalWin > 0 || scatterCount >= 3 || hasBomb) {
      setWinningPositions(newWinningPositions);
    }

    if (totalWin > 0) {
      setWinAmount(totalWin);
      setWinningLines(linesWon);
      setShowWinEffect(true);
      
      if (soundEnabled && winSoundRef.current) {
        winSoundRef.current.currentTime = 0;
        winSoundRef.current.play().catch(err => console.log("Win sound failed:", err));
      }

      setTimeout(() => {
        setShowWinEffect(false);
        if (winSoundRef.current) {
          winSoundRef.current.pause();
          winSoundRef.current.currentTime = 0;
        }
      }, 3000);
      
      if (totalWin >= totalBet * 50) {
        setMessage(`¡GRAN GANANCIA! Ganaste ${totalWin} 💎`);
      } else {
        setMessage(`¡Ganaste ${totalWin} 💎!`);
      }
      
      const newTotal = currentDiamonds + totalWin;
      setProfile(prev => ({ ...prev, store_diamonds: newTotal }));
      await supabase.from('profiles').update({ store_diamonds: newTotal }).eq('id', user.id);
      
      const newMachineBalance = machineBalance - totalWin;
      setMachineBalance(newMachineBalance);
      await supabase.from('game_machine_state').update({ available_diamonds: newMachineBalance }).eq('id', 1);
    } else if (hasBomb) {
      setShowLossEffect(true);
      setTimeout(() => setShowLossEffect(false), 2000);
    } else if (scatterCount < 3) {
      // Analyze why it lost
      let almostWin = false;
      const almostPositions: { col: number, row: number, text: string }[] = [];
      
      PAYLINES.forEach((line) => {
        const lineSymbols = line.map((row, col) => finalReels[col][row]);
        let matchCount = 1;
        let firstSymbol = lineSymbols[0];
        
        if (firstSymbol === '💎') {
          const nextNonWild = lineSymbols.find(s => s !== '💎');
          firstSymbol = nextNonWild || '🏆';
        }

        for (let i = 1; i < 5; i++) {
          if (lineSymbols[i] === firstSymbol || lineSymbols[i] === '💎') {
            matchCount++;
          } else {
            break;
          }
        }

        if (matchCount === 2) {
          almostWin = true;
          for (let i = 0; i < 2; i++) {
            almostPositions.push({ col: i, row: line[i], text: 'CASI' });
          }
        }
      });

      if (almostWin) {
        setMessage('¡Sigue intentando! Te faltó un símbolo para completar la línea.');
        setWinningPositions(almostPositions);
      } else {
        setMessage('¡Sigue intentando! No se formaron combinaciones ganadoras.');
      }
      setShowLossEffect(true);
      setTimeout(() => setShowLossEffect(false), 2000);
    }
  };

  if (!profile) return <div className="p-8 text-center font-black uppercase">Cargando...</div>;

  if (isMachineBusy) {
    return (
      <div className="min-h-screen bg-[#0a235c] flex items-center justify-center p-4 text-center">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-slate-900 border-4 border-red-500 rounded-3xl p-8 max-w-md w-full shadow-2xl"
        >
          <span className="text-6xl mb-4 block">🚫🎰</span>
          <h2 className="text-2xl font-black text-white uppercase italic mb-4">Máquina Ocupada</h2>
          <p className="text-slate-400 font-bold mb-6 uppercase text-xs tracking-widest">
            Lo sentimos, <span className="text-yellow-400">{busyUserName}</span> está jugando en este momento.
          </p>
          <div className="animate-pulse flex flex-col items-center gap-2">
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <motion.div 
                animate={{ x: [-100, 400] }}
                transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                className="w-20 h-full bg-red-500"
              />
            </div>
            <span className="text-[10px] font-black text-red-400 uppercase">Esperando turno...</span>
          </div>
        </motion.div>
      </div>
    );
  }

  if (machineBalance <= 0) {
    return (
      <div className="min-h-screen bg-[#0a235c] flex items-center justify-center p-4 text-center">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-slate-900 border-4 border-blue-500 rounded-3xl p-8 max-w-md w-full shadow-2xl"
        >
          <span className="text-6xl mb-4 block">⏳💎</span>
          <h2 className="text-2xl font-black text-white uppercase italic mb-4">Máquina en Recarga</h2>
          <p className="text-slate-400 font-bold mb-6 uppercase text-xs tracking-widest">
            Regresa pronto mientras Recargamos la máquina.
          </p>
          <div className="flex flex-col items-center gap-2">
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <motion.div 
                animate={{ width: ["0%", "100%"] }}
                transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                className="h-full bg-blue-500"
              />
            </div>
            <span className="text-[10px] font-black text-blue-400 uppercase">Procesando diamantes...</span>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a235c] p-2 sm:p-8 flex flex-col items-center justify-center font-sans overflow-hidden relative">
      {/* Background rays */}
      <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ background: 'repeating-conic-gradient(from 0deg, transparent 0deg 15deg, #1e40af 15deg 30deg)' }}></div>

      <div className="w-full max-w-5xl relative z-10 flex flex-col gap-2 sm:gap-4">
        <AnimatePresence>
          {showWinEffect && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.5 }}
              className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none"
            >
              <div className="bg-yellow-400/20 absolute inset-0 backdrop-blur-sm" />
              <motion.div 
                animate={{ rotate: [0, 10, -10, 0], scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 0.5 }}
                className="text-8xl sm:text-[12rem] drop-shadow-[0_0_50px_rgba(250,204,21,1)] relative z-10"
              >
                💎✨💰
              </motion.div>
            </motion.div>
          )}
          {showLossEffect && (
            <motion.div 
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -50 }}
              className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none"
            >
              <div className="bg-red-900/10 absolute inset-0 backdrop-blur-sm" />
              <motion.div 
                animate={{ x: [0, -10, 10, -10, 10, 0] }}
                transition={{ duration: 0.4 }}
                className="text-6xl sm:text-9xl drop-shadow-[0_0_30px_rgba(239,68,68,0.8)] relative z-10"
              >
                💔🎰📉
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {notification && (
          <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-[300] w-full max-w-md p-4 rounded-2xl shadow-2xl border animate-bounce-short ${notification.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
            <div className="flex items-center gap-3">
              <span className="text-2xl">{notification.type === 'success' ? '✅' : '❌'}</span>
              <p className="text-xs font-black uppercase tracking-tight">{notification.msg}</p>
            </div>
          </div>
        )}

        {showQuickRecharge && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-slate-900 border-4 border-blue-500 rounded-3xl p-6 max-w-2xl w-full relative overflow-hidden"
            >
              <button 
                onClick={() => setShowQuickRecharge(false)}
                className="absolute top-4 right-4 text-white bg-red-500 w-10 h-10 rounded-full font-black text-xl z-10"
              >
                X
              </button>
              
              <h2 className="text-2xl font-black text-yellow-400 uppercase italic mb-6 text-center">Recarga Rápida de Diamantes</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* DIAMANTE 20 */}
                <div className="bg-white p-4 rounded-2xl shadow-lg border-2 border-white flex flex-col items-center text-center">
                  <div className="relative mb-3">
                    <div className="absolute inset-0 bg-blue-600 blur-[20px] opacity-30 animate-pulse"></div>
                    <img 
                      src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
                      alt="Diamond" 
                      className="w-12 h-12 object-contain relative z-10"
                    />
                  </div>
                  <h3 className="text-xs font-black uppercase text-slate-900 mb-1">Diamante de Crédito</h3>
                  <p className="text-[8px] font-bold text-slate-500 mb-2 leading-tight">Obtén 20 diamantes para seguir jugando.</p>
                  <div className="text-lg font-black text-blue-600 mb-2">$5.00</div>
                  <WompiWidget urlPago="https://pagos.wompi.sv/IntentoPago/Redirect?id=bcc4870c-7acc-40f6-ac40-b27b782e64a5&esWidget=1" />
                </div>

                {/* DIAMANTE 100 */}
                <div className="bg-white p-4 rounded-2xl shadow-lg border-2 border-white flex flex-col items-center text-center">
                  <div className="relative mb-3">
                    <div className="absolute inset-0 bg-blue-600 blur-[20px] opacity-30 animate-pulse"></div>
                    <img 
                      src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${diamondFrame.toString().padStart(3, '0')}-removebg-preview.png`} 
                      alt="Diamond" 
                      className="w-12 h-12 object-contain relative z-10"
                    />
                  </div>
                  <h3 className="text-xs font-black uppercase text-slate-900 mb-1">Diamante de Crédito</h3>
                  <p className="text-[8px] font-bold text-slate-500 mb-2 leading-tight">Obtén 100 diamantes de microcrédito.</p>
                  <div className="text-lg font-black text-blue-600 mb-2">$25.00</div>
                  <WompiWidget urlPago="https://pagos.wompi.sv/IntentoPago/Redirect?id=0c791599-d163-4cde-b410-1865c1d7e04b&esWidget=1" />
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* DIAMOND BURST OVERLAY */}
        {showBurst && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
               {[...Array(20)].map((_, i) => (
                 <img
                   key={i}
                   src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${(burstFrame + i * 3) % 62}.png`} 
                   className="absolute w-16 h-16 object-contain animate-float-up"
                   style={{
                     left: `${Math.random() * 100}%`,
                     top: `${Math.random() * 100}%`,
                     animationDelay: `${Math.random()}s`,
                     animationDuration: `${1 + Math.random()}s`
                   }}
                 />
               ))}
            </div>
            <div className="relative z-10 flex flex-col items-center">
              <img 
                src={`https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newBankVideoDiamanteAnimado/videoDiamante_${burstFrame.toString().padStart(3, '0')}-removebg-preview.png`}
                alt="Diamond Burst"
                className="w-64 h-64 object-contain drop-shadow-[0_0_50px_rgba(59,130,246,1)]"
              />
              <h2 className="text-5xl font-black text-white uppercase italic tracking-tighter mt-8 animate-bounce">
                ¡Recarga Exitosa!
              </h2>
            </div>
          </div>
        )}

        {showPaytable && (
          <div className="absolute inset-0 z-50 bg-[#051130]/95 rounded-3xl p-4 sm:p-8 overflow-y-auto border-4 border-blue-500 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl sm:text-4xl font-black text-yellow-400 drop-shadow-md">TABLA DE PAGOS</h2>
              <button onClick={() => setShowPaytable(false)} className="text-white font-black text-2xl bg-red-500 w-10 h-10 rounded-full hover:bg-red-600 transition-colors">X</button>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8">
              <div className="bg-blue-900/50 p-4 rounded-xl border-2 border-blue-400/30">
                <h3 className="text-xl font-black text-white mb-4 border-b-2 border-blue-400/30 pb-2">SÍMBOLOS NORMALES</h3>
                <div className="space-y-2">
                  {Object.entries(PAYTABLE).filter(([sym]) => !['🍀', '🏆'].includes(sym)).map(([sym, pays]) => (
                    <div key={sym} className="flex items-center justify-between bg-black/20 p-2 rounded-lg">
                      <span className="text-3xl">{sym}</span>
                      <div className="flex gap-4 text-xs sm:text-sm font-bold text-yellow-300">
                        <span>3x: {pays[3]}</span>
                        <span>4x: {pays[4]}</span>
                        <span>5x: {pays[5]}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 sm:space-y-8">
                <div className="bg-blue-900/50 p-4 rounded-xl border-2 border-blue-400/30">
                  <h3 className="text-xl font-black text-white mb-4 border-b-2 border-blue-400/30 pb-2">SÍMBOLOS ESPECIALES</h3>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 bg-black/20 p-3 rounded-lg">
                      <span className="text-3xl shrink-0">💎</span>
                      <div>
                        <p className="text-yellow-400 font-black">COMODÍN</p>
                        <p className="text-white text-xs">Sustituye cualquier símbolo (excepto scatter/bomba).</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-black/20 p-3 rounded-lg">
                      <span className="text-3xl shrink-0">🍀</span>
                      <div>
                        <p className="text-yellow-400 font-black">DISPERSIÓN</p>
                        <p className="text-white text-xs">3+ en cualquier posición = 10 GIROS GRATIS (+1 por extra).</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-black/20 p-3 rounded-lg">
                      <span className="text-3xl shrink-0">🏆</span>
                      <div>
                        <p className="text-yellow-400 font-black">PREMIO MAYOR</p>
                        <p className="text-white text-xs">5 en línea = 5000x apuesta por línea.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-red-900/40 p-3 rounded-lg border border-red-500/30">
                      <span className="text-3xl shrink-0">💣</span>
                      <div>
                        <p className="text-red-400 font-black">BOMBA</p>
                        <p className="text-white text-xs">¡Pérdida total! Anula las ganancias del giro.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-900/50 p-4 rounded-xl border-2 border-blue-400/30">
                  <h3 className="text-xl font-black text-white mb-2">REGLAS</h3>
                  <ul className="text-white text-xs space-y-2 list-disc pl-4">
                    <li>20 líneas de pago fijas.</li>
                    <li>Ganancias pagan de izquierda a derecha.</li>
                    <li>Ganancia total = premio × apuesta por línea.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Top Bar */}
        <div className="flex flex-row justify-between items-center bg-[#0f3a8d]/80 backdrop-blur-sm p-2 sm:p-3 rounded-2xl sm:rounded-full border-2 sm:border-4 border-[#1e40af] shadow-xl gap-2 sm:gap-4 relative">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => {
                const newState = !soundEnabled;
                setSoundEnabled(newState);
                localStorage.setItem('newbank_sound_enabled', String(newState));
                window.dispatchEvent(new Event('soundStateChanged'));
              }}
              className={`${soundEnabled ? 'bg-yellow-500 border-yellow-300' : 'bg-slate-500 border-slate-300'} w-8 h-8 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-2 sm:border-4 shadow-lg text-sm sm:text-2xl shrink-0 transition-colors`}
            >
              {soundEnabled ? '🔊' : '🔇'}
            </button>
            <div className="bg-gradient-to-b from-red-500 to-red-700 px-2 sm:px-6 py-1 sm:py-2 rounded-full border-2 sm:border-4 border-red-300 shadow-lg flex items-center gap-1 sm:gap-2">
              <div className="flex flex-col items-center">
                <span className="text-white font-black text-[8px] sm:text-xs uppercase leading-none">APUESTA</span>
                <span className="text-yellow-300 font-black text-[10px] sm:text-sm leading-none">{totalBet}</span>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => changeBet(-1)} disabled={spinning || totalBet <= 5} className="w-5 h-5 sm:w-8 sm:h-8 bg-black/30 rounded-full text-white font-black flex items-center justify-center hover:bg-black/50 disabled:opacity-50 text-xs">-</button>
                <button onClick={() => changeBet(1)} disabled={spinning || totalBet >= 200} className="w-5 h-5 sm:w-8 sm:h-8 bg-black/30 rounded-full text-white font-black flex items-center justify-center hover:bg-black/50 disabled:opacity-50 text-xs">+</button>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center absolute left-1/2 -translate-x-1/2 -top-2 sm:top-1/2 -translate-y-1/2 scale-[0.7] sm:scale-100 z-20">
            <div className="bg-gradient-to-b from-yellow-400 to-yellow-600 px-6 sm:px-12 py-1 sm:py-3 rounded-t-3xl border-2 sm:border-4 border-yellow-200 shadow-xl relative">
              <h1 className="text-xl sm:text-4xl font-black text-red-600 drop-shadow-[0_2px_2px_rgba(255,255,255,0.8)] tracking-widest">GANANCIA</h1>
            </div>
            <div className="bg-gradient-to-b from-yellow-500 to-orange-500 px-4 sm:px-8 py-0.5 rounded-b-2xl border-x-2 sm:border-x-4 border-b-2 sm:border-b-4 border-yellow-200 shadow-lg -mt-1 z-10 min-w-[80px] sm:min-w-[120px] text-center">
              <span className="text-white font-black text-sm sm:text-2xl drop-shadow-md">{winAmount > 0 ? winAmount : '---'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-gradient-to-b from-green-500 to-green-700 px-2 sm:px-6 py-1 sm:py-2 rounded-full border-2 sm:border-4 border-green-300 shadow-lg flex flex-col items-center">
              <span className="text-white font-black text-[8px] sm:text-xs uppercase leading-none">SALDO</span>
              <span className="text-yellow-300 font-black text-[10px] sm:text-xl leading-none">{displayDiamonds}</span>
            </div>
          </div>
        </div>

        {/* Machine Balance / Jackpot */}
        <div className="flex justify-center relative z-10">
          <div className="bg-gradient-to-b from-blue-900/80 to-blue-950/80 backdrop-blur-sm px-4 sm:px-12 py-1 sm:py-4 rounded-full border-2 sm:border-4 border-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.3)] flex items-center gap-2 sm:gap-6">
            <span className="text-blue-200 font-black text-[8px] sm:text-lg uppercase tracking-widest">PREMIO MAYOR</span>
            <div className="flex items-center gap-1 sm:gap-3">
              <span className="text-lg sm:text-4xl">💎</span>
              <span className="text-cyan-400 font-black text-sm sm:text-5xl drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]">{machineBalance.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Slot Machine Grid */}
        <div className="bg-gradient-to-b from-[#0f3a8d] to-[#0a235c] p-1 sm:p-4 rounded-2xl sm:rounded-3xl border-2 sm:border-8 border-yellow-400 shadow-2xl relative">
          <div className="grid grid-cols-5 gap-0.5 sm:gap-2 bg-[#051130] p-0.5 sm:p-2 rounded-lg h-[180px] sm:h-[400px]">
            {reels.map((col, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-0.5 sm:gap-2 border-r border-blue-900/30 last:border-0 relative overflow-hidden">
                {col.map((symbol, rowIdx) => {
                  const winningPos = winningPositions.find(p => p.col === colIdx && p.row === rowIdx);
                  const isWinning = !!winningPos;
                  const isCasi = isWinning && winningPos.text === 'CASI';
                  const isDimmed = winningPositions.length > 0 && !isWinning;
                  
                  return (
                    <motion.div 
                      key={rowIdx} 
                      layout
                      className={`flex-1 flex items-center justify-center text-2xl sm:text-6xl drop-shadow-md rounded transition-all duration-300 relative ${
                        isWinning 
                          ? winningPos.isBomb 
                            ? 'bg-red-500/40 scale-105 z-10 shadow-lg border border-red-400'
                            : isCasi
                              ? 'bg-orange-500/40 scale-105 z-10 shadow-md border border-orange-300'
                              : 'bg-yellow-400/40 scale-105 z-10 shadow-lg border border-yellow-300' 
                          : isDimmed 
                            ? 'opacity-20' 
                            : 'bg-blue-900/10'
                      }`}
                    >
                      {symbol}
                      {isWinning && (winningPos.amount || winningPos.text) && (
                        <motion.div 
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none"
                        >
                          <span className={`font-black text-[8px] sm:text-xl drop-shadow-md px-1.5 py-0.5 rounded-full ${winningPos.isBomb ? 'bg-red-600 text-white' : isCasi ? 'bg-orange-500 text-white' : 'bg-green-500 text-white'}`}>
                            {winningPos.text || `+${winningPos.amount}`}
                          </span>
                        </motion.div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Message */}
        <div className="text-center h-4 sm:h-8">
          <p className="text-yellow-300 font-black text-[10px] sm:text-xl uppercase tracking-widest animate-pulse">{message}</p>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-center bg-[#4fb3ff]/90 backdrop-blur-sm p-2 sm:p-3 rounded-2xl sm:rounded-full border-2 sm:border-4 border-[#2589d6] shadow-xl gap-2 sm:gap-4">
          <div className="flex gap-2 w-full sm:w-auto">
            <button onClick={() => setAutoSpins(prev => prev > 0 ? 0 : 10)} disabled={spinning && autoSpins === 0} className="flex-1 sm:flex-none bg-gradient-to-b from-pink-500 to-pink-700 text-white px-3 sm:px-6 py-1.5 sm:py-2 rounded-full font-black text-[10px] sm:text-sm border border-pink-300 shadow-md disabled:opacity-50">
              {autoSpins > 0 ? `PARAR (${autoSpins})` : 'AUTO'}
            </button>
            <button onClick={() => setShowPaytable(!showPaytable)} className="flex-1 sm:flex-none bg-gradient-to-b from-blue-500 to-blue-700 text-white px-3 sm:px-6 py-1.5 sm:py-2 rounded-full font-black text-[10px] sm:text-sm border border-blue-300 shadow-md">PAGOS</button>
          </div>

          <button 
            onClick={spin}
            disabled={spinning}
            className={`w-full sm:w-auto bg-gradient-to-b from-green-400 to-green-600 text-white px-8 sm:px-16 py-2.5 sm:py-4 rounded-full font-black text-xl sm:text-4xl border-2 sm:border-4 border-green-200 shadow-[0_4px_0_#166534] sm:shadow-[0_8px_0_#166534] active:translate-y-1 active:shadow-none transition-all ${spinning ? 'opacity-50' : 'hover:brightness-110'}`}
          >
            {freeSpins > 0 ? `GRATIS (${freeSpins})` : 'GIRAR'}
          </button>

          <div className="hidden sm:flex gap-2">
            <button 
              onClick={() => {
                if (200 > (profile?.store_diamonds || 0)) {
                  setShowQuickRecharge(true);
                } else {
                  setTotalBet(200);
                }
              }} 
              disabled={spinning} 
              className="bg-gradient-to-b from-purple-500 to-purple-700 text-white px-6 py-2 rounded-full font-black text-sm border border-purple-300 shadow-md disabled:opacity-50"
            >
              MÁX
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Games;
