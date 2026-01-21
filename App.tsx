
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Side } from './types';
import mujerPush from './imagenes/mujer_push.png';
import hombrePush from './imagenes/hombre_push.png';
import { io, Socket } from 'socket.io-client';

const actorleft = "MUJERES";
const actorright = "HOMBRES";

const App: React.FC = () => {
  const [wallPosition, setWallPosition] = useState(50);
  const [count1, setCount1] = useState(0);
  const [count2, setCount2] = useState(0);
  const [targetPosition, setTargetPosition] = useState(50);
  const [winner, setWinner] = useState<Side | 'TIE' | null>(null);
  const [timeLeft, setTimeLeft] = useState(60); // Reducido por defecto para pruebas rápidas
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [isTimedMode, setIsTimedMode] = useState(false); // Nuevo: Modo temporizador opcional
  const [socket, setSocket] = useState<Socket | null>(null);
  const [tiktokUsername, setTiktokUsername] = useState('');
  const [tiktokInput, setTiktokInput] = useState('');
  const [isTiktokConnected, setIsTiktokConnected] = useState(false);
  const [winStats, setWinStats] = useState({ MUJERES: 0, HOMBRES: 0 });

  const arenaRef = useRef<HTMLDivElement>(null);

  const getActorLimits = useCallback(() => {
    if (!arenaRef.current) return { min: 20, max: 80 };
    const containerWidth = arenaRef.current.offsetWidth;
    const actorWidth = Math.min(140, containerWidth * 0.35);
    const actorPercentage = (actorWidth / containerWidth) * 100;

    return {
      min: actorPercentage,
      max: 100 - actorPercentage
    };
  }, []);

  const handleIncrement = useCallback((side: Side) => {
    // Si hay ganador, no permitir más puntos
    if (winner) return;

    // Si el modo tiempo está activo, el reloj debe estar corriendo
    if (isTimedMode && !isTimerActive) return;

    const { min, max } = getActorLimits();
    const distanceToCover = 50 - min;
    const step = distanceToCover / 20;

    if (side === Side.LEFT) {
      setCount2((prev) => prev + 1);
      setTargetPosition((prev) => Math.max(min, prev - step));
    } else {
      setCount1((prev) => prev + 1);
      setTargetPosition((prev) => Math.min(max, prev + step));
    }
  }, [winner, isTimerActive, isTimedMode, getActorLimits]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (winner) return;
      const key = event.key.toLowerCase();
      if (key === '<') {
        handleIncrement(Side.RIGHT);
      } else if (key === 'ç') {
        handleIncrement(Side.LEFT);
      } else if (event.code === 'Space') {
        event.preventDefault();
        if (isTimedMode) {
          setIsTimerActive(prev => !prev);
        }
      } else if (key === 't') {
        // Tecla T para alternar modo de tiempo
        setIsTimedMode(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [winner, handleIncrement, isTimedMode]);

  // Socket.io connection and TikTok events
  useEffect(() => {
    const newSocket = io('http://localhost:3001');
    setSocket(newSocket);

    newSocket.on('connected', (user) => {
      setTiktokUsername(user);
      setIsTiktokConnected(true);
    });

    newSocket.on('disconnected', () => {
      setIsTiktokConnected(false);
      setTiktokUsername('');
    });

    newSocket.on('updateStats', (stats: { MUJERES: number, HOMBRES: number }) => {
      setWinStats(stats);
    });

    newSocket.on('chat', (data: { uniqueId: string, comment: string }) => {
      const msg = data.comment.toLowerCase();
      if (msg.includes('mujer')) {
        handleIncrement(Side.RIGHT);
      } else if (msg.includes('hombre')) {
        handleIncrement(Side.LEFT);
      }
    });

    newSocket.on('gift', (data: { uniqueId: string, giftName: string, diamondCount: number, repeatCount: number }) => {
      // Movement based on gift value. 1 diamond = 1 extra push
      const pulls = Math.max(1, Math.floor(data.diamondCount / 5));

      // Decidimos para qué lado va el regalo (podríamos usar el nombre del regalo o dejarlo aleatorio/basado en el equipo del usuario)
      // Por simplicidad, si el giftName contiene algo relacionado con girl/boy o lo repartimos.
      // Pero mejor: regalos mueven el lado que el usuario prefiera? No, usualmente el juego tiene regalos para ambos lados.
      // Por ahora, moveremos un poco para ambos lados o según el nombre si contiene girl/boy.

      const giftName = data.giftName.toLowerCase();
      if ( giftName.includes('rose')) {
        for (let i = 0; i < 10; i++) handleIncrement(Side.RIGHT);
      } else if (giftName.includes('GG')) {
        for (let i = 0; i < 10; i++) handleIncrement(Side.LEFT);
      }
        // } else {
      //   // Regalo genérico: movemos según el equipo que "apoye" el usuario si tuviéramos esa info
      //   // O simplemente movemos el lado con menos puntos para equilibrar
      //   // O 50/50
      //   // if (Math.random() > 0.5) {
      //   //   for (let i = 0; i < pulls; i++) handleIncrement(Side.RIGHT);
      //   // } else {
      //   //   for (let i = 0; i < pulls; i++) handleIncrement(Side.LEFT);
      //   // }
      // }
    });

    return () => {
      newSocket.close();
    };
  }, [handleIncrement]);

  const connectToTiktok = () => {
    if (socket && tiktokInput) {
      socket.emit('setTargetUser', tiktokInput);
    }
  };

  useEffect(() => {
    let animationFrameId: number;
    const animate = () => {
      setWallPosition((prev) => {
        const diff = targetPosition - prev;
        if (Math.abs(diff) < 0.01) return targetPosition;
        return prev + diff * 0.15;
      });
      animationFrameId = requestAnimationFrame(animate);
    };
    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, [targetPosition]);

  useEffect(() => {
    const { min, max } = getActorLimits();
    if (winner) return;

    if (targetPosition <= min + 0.1) {
      handleWin(Side.RIGHT);
    } else if (targetPosition >= max - 0.1) {
      handleWin(Side.LEFT);
    }
  }, [targetPosition, winner, getActorLimits]);

  const handleWin = (result: Side | 'TIE') => {
    setWinner(result);
    setIsTimerActive(false);

    // Register win on server if not a tie
    if (result !== 'TIE' && socket) {
      socket.emit('registerWin', result);
    }

    // Reproducir sonido de ganador
    const victorySound = new Audio('https://assets.mixkit.co/active_storage/sfx/2044/2044-preview.mp3');
    victorySound.play().catch(err => console.error("Error playing sound:", err));

    setTimeout(() => {
      setCount1(0);
      setCount2(0);
      setTargetPosition(50);
      setWinner(null);
      setTimeLeft(isTimedMode ? 60 : 3600);
    }, 4000);
  };

  useEffect(() => {
    let interval: number | undefined;
    if (isTimedMode && isTimerActive && timeLeft > 0) {
      interval = window.setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (isTimedMode && timeLeft === 0 && !winner) {
      setIsTimerActive(false);
      if (count1 > count2) handleWin(Side.LEFT);
      else if (count2 > count1) handleWin(Side.RIGHT);
      else handleWin('TIE');
    }
    return () => clearInterval(interval);
  }, [isTimedMode, isTimerActive, timeLeft, winner, count1, count2]);

  const formatTime = (seconds: number) => {
    if (!isTimedMode) return "∞";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="relative w-full h-full bg-black flex flex-col items-center overflow-hidden font-sans select-none touch-none">

      {/* 1. SECCIÓN SUPERIOR: Marcadores y TikTok Connection */}
      <div className="w-full pt-6 pb-2 flex flex-col items-center z-50 bg-gradient-to-b from-black/90 to-transparent">

        {/* TikTok Bar */}
        <div className="w-full max-w-md px-4 mb-4 flex gap-2">
          <input
            type="text"
            value={tiktokInput}
            onChange={(e) => setTiktokInput(e.target.value)}
            placeholder="TikTok Username"
            className="flex-1 bg-zinc-800 border border-white/10 rounded-lg px-3 py-1 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors"
          />
          <button
            onClick={connectToTiktok}
            className={`px-4 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${isTiktokConnected ? 'bg-emerald-600 text-white' : 'bg-cyan-600 text-white shadow-[0_0_10px_rgba(8,145,178,0.5)]'
              }`}
          >
            {isTiktokConnected ? 'CONECTADO' : 'CONECTAR'}
          </button>
        </div>

        <div className="flex justify-between w-[95%] max-w-md gap-2 mb-2">
          <div className="flex-1 bg-blue-600/90 border border-white/20 p-2 rounded-xl shadow-lg">
            <p className="text-[15px] text-blue-100 font-black uppercase text-center">{actorleft}</p>
            <p className="text-2xl xs:text-3xl font-black text-white text-center leading-none">{count1}</p>
            <div className="mt-1 pt-1 border-t border-white/10 flex justify-center gap-1">
              <span className="text-[8px] text-blue-200 uppercase font-bold">Victorias:</span>
              <span className="text-[10px] text-white font-black">{winStats.MUJERES}</span>
            </div>
          </div>

          <div className="flex flex-col justify-center items-center px-2 min-w-[90px]">
            <div
              onClick={() => setIsTimedMode(!isTimedMode)}
              className={`cursor-pointer transition-all ${isTimedMode ? 'text-emerald-400 animate-pulse' : 'text-zinc-500'}`}
            >
              <div className="text-xl font-mono font-black text-center">{formatTime(timeLeft)}</div>
              <div className="text-[6px] text-center font-bold uppercase tracking-widest">
                {isTimedMode ? 'MODO TIEMPO' : 'MODO LIBRE'}
              </div>
            </div>
          </div>

          <div className="flex-1 bg-red-600/90 border border-white/20 p-2 rounded-xl shadow-lg">
            <p className="text-[15px] text-red-100 font-black uppercase text-center">{actorright}</p>
            <p className="text-2xl xs:text-3xl font-black text-white text-center leading-none">{count2}</p>
            <div className="mt-1 pt-1 border-t border-white/10 flex justify-center gap-1">
              <span className="text-[8px] text-red-200 uppercase font-bold">Victorias:</span>
              <span className="text-[10px] text-white font-black">{winStats.HOMBRES}</span>
            </div>
          </div>
        </div>

        {/* Toggle visual más claro para el modo */}
        <button
          onClick={() => setIsTimedMode(!isTimedMode)}
          className="text-[7px] bg-white/10 px-2 py-1 rounded-full text-white/40 hover:bg-white/20 transition-colors uppercase font-bold"
        >
          Presiona [T] para cambiar modo
        </button>
      </div>

      {/* 2. ARENA DE DUELO */}
      <div ref={arenaRef} className="relative w-full h-[45vh] border-y border-white/10 overflow-hidden bg-zinc-900">
        <div className="absolute h-full overflow-hidden" style={{ left: 0, width: `${wallPosition}%` }}>
          <img src="https://images.unsplash.com/photo-1534796636912-3b95b3ab5986?q=80&w=1000&auto=format&fit=crop" className="absolute inset-0 w-full h-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-blue-900/40 mix-blend-multiply" />
          <div className="absolute bottom-0 right-0 w-48 xs:w-56 h-[90%] z-10 flex flex-col justify-end">
            <img
              src={mujerPush}
              className="w-full h-full object-contain object-bottom filter drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)]"
              style={{ transform: 'scale(1.5)', transformOrigin: 'bottom right' }}
            />
          </div>
        </div>

        <div className="absolute h-full w-5 xs:w-7 z-20 flex items-center justify-center" style={{ left: `calc(${wallPosition}% - 10px)` }}>
          <div className="h-full w-full bg-slate-800 border-x border-slate-400 flex flex-col items-center justify-between py-4 shadow-xl">
            <div className="flex-1 w-0.5 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,1)] animate-pulse" />
            <div className="w-3 h-3 rounded-full bg-red-500 animate-ping my-2" />
            <div className="flex-1 w-0.5 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,1)] animate-pulse" />
          </div>
        </div>

        <div className="absolute h-full overflow-hidden" style={{ left: `${wallPosition}%`, right: 0 }}>
          <img src="https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=1000&auto=format&fit=crop" className="absolute inset-0 w-full h-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-red-900/40 mix-blend-multiply" />
          <div className="absolute bottom-0 left-0 w-48 xs:w-56 h-[90%] z-10 flex flex-col justify-end">
            <img
              src={hombrePush}
              className="w-full h-full object-contain object-bottom filter drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)]"
              style={{ transform: 'scale(1.5)', transformOrigin: 'bottom left' }}
            />
          </div>
        </div>
      </div>

      {/* 3. BOTONES DE CONTROL */}
      <div className="w-full flex-1 flex flex-col justify-center items-center z-50 px-4 min-h-[180px]">
        <div className="flex justify-center gap-6 xs:gap-10 items-center w-full max-w-sm">
          <button
            onClick={() => handleIncrement(Side.RIGHT)}
            disabled={!!winner || (isTimedMode && !isTimerActive)}
            className="w-20 h-20 xs:w-24 xs:h-24 bg-blue-600 rounded-full border-b-[6px] border-blue-900 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center transition-all shadow-xl disabled:opacity-30 disabled:grayscale"
          >
            <span className="text-white font-black text-3xl italic">{"<"}</span>
            <span className="text-blue-200 text-[8px] font-black uppercase">AZUL</span>
          </button>

          <div className="flex flex-col gap-2">
            {isTimedMode && (
              <button
                onClick={() => setIsTimerActive(!isTimerActive)}
                className={`px-4 py-3 rounded-xl font-black text-[9px] border-2 transition-all shadow-md uppercase tracking-tighter ${isTimerActive ? 'bg-amber-500 border-amber-300 text-white' : 'bg-white border-slate-300 text-slate-900'
                  }`}
              >
                {isTimerActive ? 'PAUSAR' : 'INICIAR'}
              </button>
            )}
            <button
              onClick={() => setIsTimedMode(!isTimedMode)}
              className="px-4 py-2 rounded-lg font-black text-[7px] bg-zinc-800 text-white/50 border border-white/10 uppercase"
            >
              {isTimedMode ? 'QUITAR TIEMPO' : 'PONER TIEMPO'}
            </button>
          </div>

          <button
            onClick={() => handleIncrement(Side.LEFT)}
            disabled={!!winner || (isTimedMode && !isTimerActive)}
            className="w-20 h-20 xs:w-24 xs:h-24 bg-red-600 rounded-full border-b-[6px] border-red-900 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center transition-all shadow-xl disabled:opacity-30 disabled:grayscale"
          >
            <span className="text-white font-black text-3xl italic">{"Ç"}</span>
            <span className="text-red-200 text-[8px] font-black uppercase">ROJO</span>
          </button>
        </div>
      </div>

      {/* 4. ESPACIO PARA COMENTARIOS */}
      <div className="h-[12vh] w-full bg-gradient-to-t from-black to-transparent pointer-events-none flex items-end justify-center pb-4">
        <p className="text-[7px] text-white/10 font-bold uppercase tracking-[0.4em]">Arena de Combate v2.1</p>
      </div>

      {/* Overlay de Ganador */}
      {winner && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-sm p-6">
          <div className={`w-full max-w-xs p-8 rounded-[2.5rem] text-center border-4 border-white/20 shadow-2xl ${winner === Side.LEFT ? 'bg-blue-700' : winner === Side.RIGHT ? 'bg-red-700' : 'bg-zinc-800'
            }`}>
            <h2 className="text-white/70 text-[10px] font-black tracking-widest uppercase mb-2">DUELO TERMINADO</h2>
            <h1 className="text-5xl font-black text-white italic mb-4 uppercase tracking-tighter">
              {winner === 'TIE' ? 'EMPATE' : 'GANADOR'}
            </h1>
            <div className="bg-white text-black py-3 px-6 rounded-xl inline-block shadow-lg">
              <p className="text-lg font-black uppercase tracking-tight leading-tight">
                {winner === Side.LEFT ? actorleft + ' GANAN' : winner === Side.RIGHT ? actorright + ' GANAN' : 'NADIE'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
