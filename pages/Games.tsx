import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabase';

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

  const betPerLine = totalBet / 20;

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
    setTotalBet(prev => {
      const currentIndex = steps.indexOf(prev);
      let nextIndex = currentIndex + delta;
      if (nextIndex < 0) nextIndex = 0;
      if (nextIndex >= steps.length) nextIndex = steps.length - 1;
      return steps[nextIndex];
    });
  };

  const spin = async () => {
    if (!profile || spinning) return;
    
    const isFreeSpin = freeSpins > 0;
    if (!isFreeSpin && profile.store_diamonds < totalBet) {
      setMessage('¡Saldo insuficiente!');
      setAutoSpins(0);
      return;
    }

    setSpinning(true);
    setWinAmount(0);
    setMessage('');
    setWinningLines([]);
    setWinningPositions([]);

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
      checkWin(newReels, newDiamonds);
      setSpinning(false);
    }, spinDuration);
  };

  const checkWin = async (finalReels: string[][], currentDiamonds: number) => {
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
            newWinningPositions.push({ col, row, text: 'FREE' });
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

    if (totalWin > 0 || scatterCount >= 3 || hasBomb) {
      setWinningPositions(newWinningPositions);
    }

    if (totalWin > 0) {
      setWinAmount(totalWin);
      setWinningLines(linesWon);
      
      if (totalWin >= totalBet * 50) {
        setMessage(`¡BIG WIN! Ganaste ${totalWin} 💎`);
      } else {
        setMessage(`¡Ganaste ${totalWin} 💎!`);
      }
      
      const newTotal = currentDiamonds + totalWin;
      setProfile(prev => ({ ...prev, store_diamonds: newTotal }));
      await supabase.from('profiles').update({ store_diamonds: newTotal }).eq('id', user.id);
      
      const newMachineBalance = machineBalance - totalWin;
      setMachineBalance(newMachineBalance);
      await supabase.from('game_machine_state').update({ available_diamonds: newMachineBalance }).eq('id', 1);
    } else if (scatterCount < 3) {
      setMessage('¡Sigue intentando!');
    }
  };

  if (!profile) return <div className="p-8 text-center font-black uppercase">Cargando...</div>;

  return (
    <div className="min-h-screen bg-[#0a235c] p-4 sm:p-8 flex flex-col items-center justify-center font-sans overflow-hidden relative">
      {/* Background rays */}
      <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ background: 'repeating-conic-gradient(from 0deg, transparent 0deg 15deg, #1e40af 15deg 30deg)' }}></div>

      <div className="w-full max-w-5xl relative z-10">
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
                        <p className="text-yellow-400 font-black">WILD</p>
                        <p className="text-white text-xs">Sustituye cualquier símbolo (excepto scatter/bomba).</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-black/20 p-3 rounded-lg">
                      <span className="text-3xl shrink-0">🍀</span>
                      <div>
                        <p className="text-yellow-400 font-black">SCATTER</p>
                        <p className="text-white text-xs">3+ en cualquier posición = 10 GIROS GRATIS (+1 por extra).</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-black/20 p-3 rounded-lg">
                      <span className="text-3xl shrink-0">🏆</span>
                      <div>
                        <p className="text-yellow-400 font-black">JACKPOT</p>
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
        <div className="flex flex-col md:flex-row justify-between items-center mb-6 bg-[#0f3a8d] p-3 rounded-3xl md:rounded-full border-4 border-[#1e40af] shadow-2xl gap-8 md:gap-0 relative mt-12 md:mt-0">
          <div className="flex items-center gap-2 sm:gap-4 w-full md:w-auto justify-between md:justify-start">
            <div className="bg-yellow-500 w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-4 border-yellow-300 shadow-lg text-xl sm:text-2xl shrink-0">
              🔊
            </div>
            <div className="bg-gradient-to-b from-red-500 to-red-700 px-2 sm:px-6 py-2 rounded-full border-4 border-red-300 shadow-lg flex items-center justify-between gap-1 sm:gap-2 min-w-[140px] sm:min-w-[200px]">
              <div className="flex flex-col items-center shrink-0">
                <span className="text-white font-black text-[8px] sm:text-xs uppercase">APUESTA</span>
                <span className="text-yellow-300 font-black text-[10px] sm:text-sm">{totalBet} 💎</span>
              </div>
              <div className="flex items-center gap-1 sm:gap-2">
                <button onClick={() => changeBet(-1)} disabled={spinning || totalBet <= 5} className="w-6 h-6 sm:w-8 sm:h-8 bg-black/30 rounded-full text-white font-black flex items-center justify-center hover:bg-black/50 disabled:opacity-50 shrink-0">-</button>
                <span className="bg-black/30 px-2 sm:px-3 py-1 rounded-full text-yellow-300 font-black text-xs sm:text-xl min-w-[3rem] sm:min-w-[4rem] text-center shrink-0">{totalBet}</span>
                <button onClick={() => changeBet(1)} disabled={spinning || totalBet >= 200} className="w-6 h-6 sm:w-8 sm:h-8 bg-black/30 rounded-full text-white font-black flex items-center justify-center hover:bg-black/50 disabled:opacity-50 shrink-0">+</button>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center absolute left-1/2 -translate-x-1/2 -top-16 md:-top-4 scale-75 sm:scale-100">
            <div className="bg-gradient-to-b from-yellow-400 to-yellow-600 px-8 sm:px-12 py-2 sm:py-3 rounded-t-3xl border-4 border-yellow-200 shadow-xl relative">
              <div className="absolute -top-5 sm:-top-6 left-1/2 -translate-x-1/2 flex gap-1">
                <span className="text-3xl sm:text-4xl drop-shadow-md">⭐</span>
                <span className="text-4xl sm:text-5xl drop-shadow-md -mt-2">⭐</span>
                <span className="text-3xl sm:text-4xl drop-shadow-md">⭐</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-red-600 drop-shadow-[0_2px_2px_rgba(255,255,255,0.8)] tracking-widest">WIN</h1>
            </div>
            <div className="bg-gradient-to-b from-yellow-500 to-orange-500 px-6 sm:px-8 py-1 rounded-b-2xl border-x-4 border-b-4 border-yellow-200 shadow-lg -mt-1 z-10 min-w-[120px] text-center">
              <span className="text-white font-black text-xl sm:text-2xl drop-shadow-md">{winAmount > 0 ? winAmount : '---'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 w-full md:w-auto justify-between md:justify-end">
            <div className="bg-gradient-to-b from-green-500 to-green-700 px-3 sm:px-6 py-2 rounded-full border-4 border-green-300 shadow-lg flex flex-col items-center">
              <span className="text-white font-black text-[10px] sm:text-xs uppercase">Balance</span>
              <span className="bg-black/30 px-2 sm:px-4 py-0.5 rounded-full text-yellow-300 font-black text-sm sm:text-xl">{profile.store_diamonds || 0} 💎</span>
            </div>
            <div className="bg-yellow-500 w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-4 border-yellow-300 shadow-lg text-xl sm:text-2xl shrink-0">
              🏠
            </div>
          </div>
        </div>

        {/* Machine Balance / Jackpot */}
        <div className="flex justify-center mb-4 relative z-10">
          <div className="bg-gradient-to-b from-blue-900 to-blue-950 px-6 sm:px-12 py-2 sm:py-4 rounded-full border-4 border-blue-400 shadow-[0_0_30px_rgba(59,130,246,0.5)] flex items-center gap-3 sm:gap-6">
            <span className="text-blue-200 font-black text-xs sm:text-lg uppercase tracking-widest">Premio de la Máquina</span>
            <span className="text-cyan-400 font-black text-2xl sm:text-5xl drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]">{machineBalance.toLocaleString()} 💎</span>
          </div>
        </div>

        {/* Slot Machine Grid */}
        <div className="bg-gradient-to-b from-[#0f3a8d] to-[#0a235c] p-2 sm:p-4 rounded-3xl border-4 sm:border-8 border-yellow-400 shadow-[0_0_30px_rgba(250,204,21,0.3)] sm:shadow-[0_0_50px_rgba(250,204,21,0.3)] relative">
          <div className="absolute inset-0 border-2 sm:border-4 border-red-500 rounded-2xl m-1 sm:m-2 pointer-events-none"></div>
          
          <div className="grid grid-cols-5 gap-1 sm:gap-2 bg-[#051130] p-1 sm:p-2 rounded-xl h-[250px] sm:h-[400px]">
            {reels.map((col, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-1 sm:gap-2 border-r-2 border-blue-900/50 last:border-0 relative overflow-hidden bg-gradient-to-b from-blue-900/20 via-transparent to-blue-900/20">
                {col.map((symbol, rowIdx) => {
                  const winningPos = winningPositions.find(p => p.col === colIdx && p.row === rowIdx);
                  const isWinning = !!winningPos;
                  const isDimmed = winningPositions.length > 0 && !isWinning;
                  
                  return (
                    <div 
                      key={rowIdx} 
                      className={`flex-1 flex items-center justify-center text-3xl sm:text-6xl drop-shadow-[0_5px_5px_rgba(0,0,0,0.5)] rounded-lg transition-all duration-300 relative ${
                        isWinning 
                          ? winningPos.isBomb 
                            ? 'bg-red-500/40 scale-110 z-10 shadow-[0_0_20px_rgba(239,68,68,0.8)] animate-pulse border-2 border-red-400'
                            : 'bg-yellow-400/40 scale-110 z-10 shadow-[0_0_20px_rgba(250,204,21,0.8)] animate-pulse border-2 border-yellow-300' 
                          : isDimmed 
                            ? 'bg-blue-900/10 opacity-30' 
                            : 'bg-blue-900/10'
                      }`}
                    >
                      {symbol}
                      {isWinning && (winningPos.amount || winningPos.text) && (
                        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
                          <span className={`font-black text-sm sm:text-xl drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)] px-2 py-1 rounded-full ${winningPos.isBomb ? 'bg-red-600 text-white' : 'bg-green-500 text-white'}`}>
                            {winningPos.text || `+${winningPos.amount}`}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Win Line */}
          {winAmount > 0 && (
            <div className="absolute top-1/2 left-0 w-full h-1 sm:h-2 bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,1)] sm:shadow-[0_0_20px_rgba(250,204,21,1)] -translate-y-1/2 z-20 animate-pulse"></div>
          )}
        </div>

        {/* Message */}
        <div className="text-center mt-2 sm:mt-4 h-6 sm:h-8">
          <p className="text-yellow-300 font-black text-sm sm:text-xl uppercase tracking-widest animate-pulse drop-shadow-lg">{message}</p>
        </div>

        {/* Bottom Bar */}
        <div className="mt-2 sm:mt-4 flex flex-col md:flex-row justify-between items-center bg-[#4fb3ff] p-3 rounded-3xl md:rounded-full border-4 border-[#2589d6] shadow-xl gap-4 md:gap-0">
          <div className="flex gap-2 w-full md:w-auto justify-center">
            <button onClick={() => setTotalBet(200)} disabled={spinning} className="flex-1 md:flex-none bg-gradient-to-b from-purple-500 to-purple-700 text-white px-2 sm:px-4 py-2 rounded-full font-black text-[10px] sm:text-sm border-2 border-purple-300 shadow-md hover:brightness-110 disabled:opacity-50">MAX BET</button>
            <button onClick={() => setAutoSpins(prev => prev > 0 ? 0 : 10)} disabled={spinning && autoSpins === 0} className="flex-1 md:flex-none bg-gradient-to-b from-pink-500 to-pink-700 text-white px-2 sm:px-4 py-2 rounded-full font-black text-[10px] sm:text-sm border-2 border-pink-300 shadow-md hover:brightness-110 disabled:opacity-50">
              {autoSpins > 0 ? `STOP (${autoSpins})` : 'AUTO-SPIN'}
            </button>
          </div>

          <button 
            onClick={spin}
            disabled={spinning || (profile.store_diamonds < totalBet && freeSpins === 0)}
            className={`w-full md:w-auto bg-gradient-to-b from-green-400 to-green-600 text-white px-8 sm:px-12 py-3 sm:py-4 rounded-full font-black text-2xl sm:text-3xl border-4 border-green-200 shadow-[0_6px_0_#166534] sm:shadow-[0_10px_0_#166534] active:translate-y-1 sm:active:translate-y-2 active:shadow-[0_0px_0_#166534] transition-all ${spinning || (profile.store_diamonds < totalBet && freeSpins === 0) ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-110'}`}
          >
            {freeSpins > 0 ? `FREE SPIN (${freeSpins})` : 'SPIN'}
          </button>

          <div className="flex gap-2 w-full md:w-auto justify-center">
            <button onClick={() => setShowPaytable(!showPaytable)} className="flex-1 md:flex-none bg-gradient-to-b from-blue-500 to-blue-700 text-white px-2 sm:px-4 py-2 rounded-full font-black text-[10px] sm:text-sm border-2 border-blue-300 shadow-md hover:brightness-110">PAYTABLE</button>
            <button className="flex-1 md:flex-none bg-gradient-to-b from-red-500 to-red-700 text-white px-2 sm:px-4 py-2 rounded-full font-black text-[10px] sm:text-sm border-2 border-red-300 shadow-md hover:brightness-110">INFO</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Games;
