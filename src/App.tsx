import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, 
  Settings, 
  Trophy, 
  RotateCcw, 
  Home, 
  Zap, 
  Timer,
  CheckCircle2,
  XCircle,
  FileText,
  Upload,
  Plus,
  ChevronRight,
  Pause,
  Layout
} from 'lucide-react';
import { generateQuestion } from './services/geminiService';
import { GameState, Level, Team, Question, Exercise } from './types';
import { cn } from './lib/utils';

// --- Character Component ---
const Character = ({ team, pulling, side }: { team: 'yellow' | 'blue', pulling: boolean, side: 'left' | 'right', key?: string }) => {
  return (
    <motion.div 
      animate={{ 
        x: pulling ? (side === 'left' ? -20 : 20) : 0,
        rotate: pulling ? (side === 'left' ? -15 : 15) : 0,
        scale: pulling ? 1.1 : 1
      }}
      className="relative flex flex-col items-center"
    >
      <div className={cn(
        "w-16 h-24 rounded-t-3xl border-4 border-black/20 shadow-lg",
        team === 'yellow' ? "bg-game-yellow" : "bg-game-blue"
      )}>
        {/* Polo shirt detail */}
        <div className="w-full h-6 bg-white/20 mt-3" />
        {/* Face */}
        <div className="flex justify-center gap-3 mt-4">
          <div className="w-2 h-2 bg-black/60 rounded-full" />
          <div className="w-2 h-2 bg-black/60 rounded-full" />
        </div>
        <div className="w-4 h-1 bg-black/40 mx-auto mt-2 rounded-full" />
      </div>
      <div className="w-6 h-12 bg-orange-200 rounded-b-xl -mt-1 shadow-md" />
    </motion.div>
  );
};

// --- Main App ---
export default function App() {
  const [view, setView] = useState<'setup' | 'game' | 'teacher'>('setup');
  const [gameState, setGameState] = useState<GameState>({
    isStarted: false,
    topic: '',
    level: 'A1',
    team1: { name: 'Team Yellow', score: 0, currentQuestion: null, nextQuestion: null, feedback: null, lastResponseTime: null },
    team2: { name: 'Team Blue', score: 0, currentQuestion: null, nextQuestion: null, feedback: null, lastResponseTime: null },
    ropePosition: 0,
    timer: 0,
    isPaused: false,
    winner: null
  });

  const [exercises, setExercises] = useState<Exercise[]>(() => {
    const saved = localStorage.getItem('edugames_exercises');
    return saved ? JSON.parse(saved) : [];
  });

  const [availableTopics, setAvailableTopics] = useState<string[]>(() => {
    const saved = localStorage.getItem('edugames_topics');
    return saved ? JSON.parse(saved) : [
      'Simple Present',
      'Past Simple',
      'Present Continuous',
      'Future with Will',
      'Conditionals',
      'Passive Voice',
      'Phrasal Verbs',
      'Vocabulary: Travel',
      'Vocabulary: Food'
    ];
  });

  const [newTopicInput, setNewTopicInput] = useState('');
  const [isTopicSelectorOpen, setIsTopicSelectorOpen] = useState(false);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Game Logic ---
  const fetchNextQuestion = async (teamNum: 1 | 2) => {
    const q = await generateQuestion(gameState.topic, gameState.level);
    const uniqueId = `${q.id}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    setGameState(prev => ({
      ...prev,
      [`team${teamNum}`]: { 
        ...prev[`team${teamNum}` as 'team1' | 'team2'], 
        nextQuestion: { ...q, id: uniqueId }
      }
    }));
  };

  const startGame = async () => {
    if (!gameState.topic || !gameState.team1.name || !gameState.team2.name) return;
    
    setGameState(prev => ({ ...prev, isStarted: true, timer: 0, ropePosition: 0, winner: null, isPaused: false }));
    setView('game');
    
    // Initial questions: fetch 2 for each team (current and next)
    const [q1, q2, n1, n2] = await Promise.all([
      generateQuestion(gameState.topic, gameState.level),
      generateQuestion(gameState.topic, gameState.level),
      generateQuestion(gameState.topic, gameState.level),
      generateQuestion(gameState.topic, gameState.level)
    ]);
    
    const now = Date.now();
    const q1Unique = { ...q1, id: `${q1.id}-t1-${now}-${Math.random().toString(36).substr(2, 5)}` };
    const q2Unique = { ...q2, id: `${q2.id}-t2-${now}-${Math.random().toString(36).substr(2, 5)}` };
    const n1Unique = { ...n1, id: `${n1.id}-t1n-${now}-${Math.random().toString(36).substr(2, 5)}` };
    const n2Unique = { ...n2, id: `${n2.id}-t2n-${now}-${Math.random().toString(36).substr(2, 5)}` };

    setGameState(prev => ({
      ...prev,
      team1: { ...prev.team1, currentQuestion: q1Unique, nextQuestion: n1Unique, score: 0, lastResponseTime: now },
      team2: { ...prev.team2, currentQuestion: q2Unique, nextQuestion: n2Unique, score: 0, lastResponseTime: now }
    }));
  };

  useEffect(() => {
    if (view === 'game' && !gameState.isPaused && !gameState.winner) {
      timerRef.current = setInterval(() => {
        setGameState(prev => ({ ...prev, timer: prev.timer + 1 }));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [view, gameState.isPaused, gameState.winner]);

  const handleAnswer = async (teamNum: 1 | 2, answer: string) => {
    if (gameState.isPaused || gameState.winner) return;

    const team = teamNum === 1 ? gameState.team1 : gameState.team2;
    const isCorrect = answer === team.currentQuestion?.correctAnswer;
    const now = Date.now();
    const timeTaken = team.lastResponseTime ? (now - team.lastResponseTime) / 1000 : 10;

    if (isCorrect) {
      // Speed bonus: faster answers move the rope more
      const speedBonus = Math.max(5, 20 - Math.floor(timeTaken * 2));
      const movement = teamNum === 1 ? -speedBonus : speedBonus;

      setGameState(prev => {
        const currentTeam = prev[`team${teamNum}` as 'team1' | 'team2'];
        let newPos = prev.ropePosition + movement;
        let winner = null;
        if (newPos <= -100) winner = prev.team1.name;
        if (newPos >= 100) winner = prev.team2.name;

        return {
          ...prev,
          ropePosition: newPos,
          winner,
          [`team${teamNum}`]: { 
            ...currentTeam, 
            currentQuestion: currentTeam.nextQuestion, // Use prefetched question
            nextQuestion: null, // Clear next while fetching
            score: currentTeam.score + 1, 
            feedback: timeTaken < 3 ? 'FAST! 🔥' : 'CORRECT! 👍',
            lastResponseTime: now 
          }
        };
      });
      
      // Fetch new next question for this team
      await fetchNextQuestion(teamNum);
    } else {
      setGameState(prev => ({
        ...prev,
        ropePosition: prev.ropePosition + (teamNum === 1 ? 10 : -10), // Penalty: rope moves away
        [`team${teamNum}`]: { ...team, feedback: 'WRONG! ❌' }
      }));
      setTimeout(() => {
        setGameState(prev => ({
          ...prev,
          [`team${teamNum}`]: { ...prev[`team${teamNum}` as 'team1' | 'team2'], feedback: null }
        }));
      }, 1000);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim() || isChatLoading) return;

    const userMsg = chatMessage;
    setChatMessage('');
    setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsChatLoading(true);

    try {
      const { generateChatResponse } = await import('./services/geminiService');
      const response = await generateChatResponse(userMsg, chatHistory);
      setChatHistory(prev => [...prev, { role: 'model', text: response }]);
    } catch (error) {
      console.error("Chat error:", error);
    } finally {
      setIsChatLoading(false);
    }
  };

  // --- Teacher Panel Logic ---
  const addTopic = () => {
    if (!newTopicInput.trim() || availableTopics.includes(newTopicInput.trim())) return;
    const updated = [...availableTopics, newTopicInput.trim()];
    setAvailableTopics(updated);
    localStorage.setItem('edugames_topics', JSON.stringify(updated));
    setNewTopicInput('');
  };

  const removeTopic = (topic: string) => {
    const updated = availableTopics.filter(t => t !== topic);
    setAvailableTopics(updated);
    localStorage.setItem('edugames_topics', JSON.stringify(updated));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Simulation of PDF processing
    const newExercise: Exercise = {
      id: Math.random().toString(36).substr(2, 9),
      topic: gameState.topic || 'New Topic',
      level: gameState.level,
      questions: [], // In real app, extract from PDF
      fileName: file.name
    };
    
    const updated = [...exercises, newExercise];
    setExercises(updated);
    localStorage.setItem('edugames_exercises', JSON.stringify(updated));
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-900">
      <AnimatePresence mode="wait">
        {view === 'setup' && (
          <motion.div 
            key="setup"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            className="flex-1 flex flex-col items-center justify-center p-6"
          >
            <div className="text-center mb-12">
              <h1 className="text-6xl font-black text-game-yellow drop-shadow-lg italic tracking-tighter">
                EduGames
              </h1>
              <p className="text-xl font-bold text-white/60">By Profesor Randy Monsanto</p>
            </div>

            <div className="game-panel w-full max-w-md p-8 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-black text-game-yellow uppercase tracking-widest">Team 1</label>
                  <input 
                    type="text" 
                    value={gameState.team1.name}
                    onChange={e => setGameState(prev => ({ ...prev, team1: { ...prev.team1, name: e.target.value } }))}
                    className="w-full bg-slate-900 border-2 border-white/10 rounded-xl p-3 font-bold outline-none focus:border-game-yellow"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-game-blue uppercase tracking-widest">Team 2</label>
                  <input 
                    type="text" 
                    value={gameState.team2.name}
                    onChange={e => setGameState(prev => ({ ...prev, team2: { ...prev.team2, name: e.target.value } }))}
                    className="w-full bg-slate-900 border-2 border-white/10 rounded-xl p-3 font-bold outline-none focus:border-game-blue"
                  />
                </div>
              </div>

              <div className="space-y-2 relative">
                <label className="text-xs font-black text-white/40 uppercase tracking-widest">Topic (Multi-select)</label>
                <button 
                  onClick={() => setIsTopicSelectorOpen(!isTopicSelectorOpen)}
                  className={cn(
                    "w-full bg-slate-900 border-2 rounded-xl p-3 font-bold text-left flex justify-between items-center transition-all",
                    isTopicSelectorOpen ? "border-game-green shadow-[0_0_15px_rgba(34,139,34,0.2)]" : "border-white/10 hover:border-white/20"
                  )}
                >
                  <span className={cn("truncate pr-4", gameState.topic ? "text-white" : "text-white/20")}>
                    {gameState.topic || "Select topics..."}
                  </span>
                  <ChevronRight className={cn("w-5 h-5 transition-transform shrink-0", isTopicSelectorOpen ? "rotate-90 text-game-green" : "text-white/20")} />
                </button>
                
                <AnimatePresence>
                  {isTopicSelectorOpen && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border-2 border-white/10 rounded-2xl p-4 z-50 shadow-2xl"
                    >
                      <div className="flex justify-between items-center mb-3 pb-2 border-b border-white/5">
                        <span className="text-[10px] font-black text-white/40 uppercase tracking-widest">Select one or more</span>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setGameState(prev => ({ ...prev, topic: '' }));
                          }}
                          className="text-[10px] font-black text-game-red uppercase hover:underline"
                        >
                          Clear All
                        </button>
                      </div>
                      
                      <div className="max-h-60 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                        {availableTopics.map(t => {
                          const isSelected = gameState.topic.split(', ').filter(Boolean).includes(t);
                          return (
                            <button
                              key={`select-topic-${t}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                let current = gameState.topic ? gameState.topic.split(', ').filter(Boolean) : [];
                                if (current.includes(t)) {
                                  current = current.filter(item => item !== t);
                                } else {
                                  current.push(t);
                                }
                                setGameState(prev => ({ ...prev, topic: current.join(', ') }));
                              }}
                              className={cn(
                                "w-full flex items-center justify-between p-3 rounded-xl border-2 transition-all text-sm font-bold",
                                isSelected 
                                  ? "bg-game-green/10 border-game-green text-white" 
                                  : "bg-slate-900 border-transparent text-white/40 hover:bg-white/5 hover:border-white/10"
                              )}
                            >
                              <span className="truncate">{t}</span>
                              {isSelected && <CheckCircle2 className="w-4 h-4 text-game-green shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                      
                      <button 
                        onClick={() => setIsTopicSelectorOpen(false)}
                        className="w-full mt-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                      >
                        Done
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-white/40 uppercase tracking-widest">Level</label>
                <div className="grid grid-cols-4 gap-2">
                  {['A1', 'A2', 'B1', 'B2'].map(l => (
                    <button
                      key={l}
                      onClick={() => setGameState(prev => ({ ...prev, level: l as any }))}
                      className={cn(
                        "p-2 rounded-xl font-black border-2 transition-all",
                        gameState.level === l ? "bg-game-purple border-white" : "bg-slate-900 border-white/10 text-white/40"
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <button 
                onClick={startGame}
                className="w-full py-6 bg-game-green text-2xl font-black rounded-3xl shadow-[0_8px_0_#228B22] hover:translate-y-[4px] hover:shadow-[0_4px_0_#228B22] transition-all flex items-center justify-center gap-3"
              >
                <Play className="w-8 h-8 fill-current" />
                START GAME
              </button>

              <button 
                onClick={() => setView('teacher')}
                className="w-full py-3 bg-white/5 text-sm font-bold rounded-xl hover:bg-white/10 transition-all flex items-center justify-center gap-2"
              >
                <Layout className="w-4 h-4" />
                TEACHER PANEL
              </button>
            </div>

              {/* Social Media Branding */}
            <div className="mt-12 w-full max-w-3xl bg-slate-800/40 backdrop-blur-sm p-6 rounded-3xl border-2 border-white/5 flex flex-col items-center gap-4">
              <p className="text-xs font-black text-white/40 uppercase tracking-[0.2em]">Follow for more educational content</p>
              <div className="flex flex-wrap justify-center gap-8">
                <div key="social-tiktok" className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-black rounded-lg flex items-center justify-center font-black text-white text-[10px]">TIK</div>
                  <span className="font-bold text-white/80">@proferandy31</span>
                </div>
                <div key="social-instagram" className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 rounded-lg flex items-center justify-center font-black text-white text-[10px]">IG</div>
                  <span className="font-bold text-white/80">@inglesconrandy</span>
                </div>
                <div key="social-facebook" className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-black text-white text-[10px]">FB</div>
                  <span className="font-bold text-white/80">@AnotherLanguageInstitute</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'game' && (
          <motion.div 
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex-1 flex flex-col"
          >
            {/* Top Panel */}
            <div className="h-24 bg-slate-800/50 backdrop-blur-md border-b-4 border-white/5 flex items-center justify-between px-8 z-20">
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="text-xs font-black text-game-yellow uppercase">{gameState.team1.name}</p>
                  <p className="text-4xl font-black text-white">{gameState.team1.score}</p>
                </div>
              </div>

              <div className="flex flex-col items-center">
                <div className="flex items-center gap-2 bg-slate-900 px-6 py-2 rounded-full border-2 border-white/10">
                  <Timer className="w-5 h-5 text-game-red" />
                  <span className="text-2xl font-black font-mono">{formatTime(gameState.timer)}</span>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="text-left">
                  <p className="text-xs font-black text-game-blue uppercase">{gameState.team2.name}</p>
                  <p className="text-4xl font-black text-white">{gameState.team2.score}</p>
                </div>
              </div>
            </div>

            {/* Central Panel (Rope & Characters) */}
            <div className="flex-1 relative flex items-center justify-center overflow-hidden">
              {/* Center Line */}
              <div className="absolute inset-y-0 left-1/2 w-1 bg-white/10 -translate-x-1/2 z-0" />
              
              {/* Rope */}
              <motion.div 
                animate={{ x: gameState.ropePosition * 3 }}
                className="relative w-full h-4 bg-orange-900/40 flex items-center z-10"
              >
                <div className="w-full h-2 bg-orange-700 rounded-full shadow-inner" />
                <div className="absolute left-1/2 -translate-x-1/2 w-4 h-12 bg-game-red rounded-full border-4 border-white shadow-xl" />
              </motion.div>

              {/* Team 1 Characters */}
              <div className="absolute left-[15%] flex gap-4 items-end z-10">
                <Character key="team1-char1" team="yellow" pulling={gameState.ropePosition < 0} side="left" />
                <Character key="team1-char2" team="yellow" pulling={gameState.ropePosition < 0} side="left" />
              </div>

              {/* Team 2 Characters */}
              <div className="absolute right-[15%] flex gap-4 items-end z-10">
                <Character key="team2-char1" team="blue" pulling={gameState.ropePosition > 0} side="right" />
                <Character key="team2-char2" team="blue" pulling={gameState.ropePosition > 0} side="right" />
              </div>

              {/* Feedback Overlays */}
              <AnimatePresence>
                {gameState.team1.feedback && (
                  <motion.div 
                    key="team1-feedback"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1.5, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    className="absolute left-1/4 top-1/4 text-game-yellow font-black text-4xl italic z-30"
                  >
                    {gameState.team1.feedback}
                  </motion.div>
                )}
                {gameState.team2.feedback && (
                  <motion.div 
                    key="team2-feedback"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1.5, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    className="absolute right-1/4 top-1/4 text-game-blue font-black text-4xl italic z-30"
                  >
                    {gameState.team2.feedback}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Question Panels */}
            <div className="h-[40%] flex gap-4 p-4 z-20">
              {/* Team 1 Questions */}
              <div className="flex-1 game-panel p-6 flex flex-col">
                <AnimatePresence mode="wait">
                  {gameState.team1.currentQuestion ? (
                    <motion.div 
                      key={`t1-q-${gameState.team1.currentQuestion.id}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="flex-1 flex flex-col"
                    >
                      <h3 className="text-xl font-black mb-4 text-game-yellow">
                        {gameState.team1.currentQuestion.question}
                      </h3>
                      <div className="grid grid-cols-2 gap-3 flex-1">
                        {gameState.team1.currentQuestion.options.map((opt, i) => (
                          <button
                            key={`t1-q-${gameState.team1.currentQuestion?.id}-opt-${i}`}
                            onClick={() => handleAnswer(1, opt)}
                            className="bg-slate-900 hover:bg-game-yellow/20 border-2 border-white/5 rounded-xl p-3 font-bold text-sm transition-all"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="t1-loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex-1 flex items-center justify-center animate-pulse text-white/20 font-black"
                    >
                      LOADING...
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Team 2 Questions */}
              <div className="flex-1 game-panel p-6 flex flex-col">
                <AnimatePresence mode="wait">
                  {gameState.team2.currentQuestion ? (
                    <motion.div 
                      key={`t2-q-${gameState.team2.currentQuestion.id}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="flex-1 flex flex-col"
                    >
                      <h3 className="text-xl font-black mb-4 text-game-blue">
                        {gameState.team2.currentQuestion.question}
                      </h3>
                      <div className="grid grid-cols-2 gap-3 flex-1">
                        {gameState.team2.currentQuestion.options.map((opt, i) => (
                          <button
                            key={`t2-q-${gameState.team2.currentQuestion?.id}-opt-${i}`}
                            onClick={() => handleAnswer(2, opt)}
                            className="bg-slate-900 hover:bg-game-blue/20 border-2 border-white/5 rounded-xl p-3 font-bold text-sm transition-all"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="t2-loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex-1 flex items-center justify-center animate-pulse text-white/20 font-black"
                    >
                      LOADING...
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Game Controls */}
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex gap-4 z-30">
              <button 
                onClick={() => setGameState(prev => ({ ...prev, isPaused: !prev.isPaused }))} 
                className="p-4 bg-white/10 rounded-2xl hover:bg-white/20 backdrop-blur-md transition-all active:scale-95"
              >
                {gameState.isPaused ? <Play className="w-6 h-6 text-game-green" /> : <Pause className="w-6 h-6 text-white" />}
              </button>
              <button onClick={() => setView('setup')} className="p-4 bg-white/10 rounded-2xl hover:bg-white/20 backdrop-blur-md transition-all active:scale-95">
                <Home className="w-6 h-6" />
              </button>
              <button onClick={startGame} className="p-4 bg-white/10 rounded-2xl hover:bg-white/20 backdrop-blur-md transition-all active:scale-95">
                <RotateCcw className="w-6 h-6" />
              </button>
              <button 
                onClick={() => {
                  const events = ['DOUBLE POINTS!', 'STEAL TURN!', 'ROPE FREEZE!', 'SUDDEN DEATH!'];
                  const event = events[Math.floor(Math.random() * events.length)];
                  setGameState(prev => ({ 
                    ...prev, 
                    team1: { ...prev.team1, feedback: event },
                    team2: { ...prev.team2, feedback: event }
                  }));
                  setTimeout(() => {
                    setGameState(prev => ({ 
                      ...prev, 
                      team1: { ...prev.team1, feedback: null },
                      team2: { ...prev.team2, feedback: null }
                    }));
                  }, 2000);
                }}
                className="p-4 bg-game-purple/20 rounded-2xl hover:bg-game-purple/40 backdrop-blur-md transition-all active:scale-95 border-2 border-game-purple/20"
                title="Trigger Surprise Event"
              >
                <Zap className="w-6 h-6 text-game-purple" />
              </button>
            </div>

            {/* Pause Overlay */}
            <AnimatePresence>
              {gameState.isPaused && !gameState.winner && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[40] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm"
                >
                  <div className="text-center">
                    <h2 className="text-6xl font-black text-white italic mb-8">GAME PAUSED</h2>
                    <button 
                      onClick={() => setGameState(prev => ({ ...prev, isPaused: false }))}
                      className="btn-game btn-yellow text-2xl px-12 py-6 flex items-center gap-3 mx-auto"
                    >
                      <Play className="w-8 h-8 fill-current" />
                      RESUME GAME
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Winner Overlay */}
            <AnimatePresence>
              {gameState.winner && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-xl"
                >
                  <div className="text-center">
                    <Trophy className="w-32 h-32 text-game-yellow mx-auto mb-6 animate-bounce" />
                    <h2 className="text-6xl font-black text-white italic mb-4">WINNER!</h2>
                    <h3 className="text-8xl font-black text-game-yellow drop-shadow-lg mb-12">{gameState.winner}</h3>
                    <button onClick={() => setView('setup')} className="btn-game btn-yellow text-2xl px-12 py-6">
                      PLAY AGAIN
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {view === 'teacher' && (
          <motion.div 
            key="teacher"
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -100 }}
            className="flex-1 flex flex-col p-8"
          >
            <div className="flex items-center justify-between mb-12">
              <h2 className="text-4xl font-black text-game-purple flex items-center gap-4">
                <Layout className="w-10 h-10" />
                TEACHER PANEL
              </h2>
              <button onClick={() => setView('setup')} className="p-4 bg-white/10 rounded-2xl hover:bg-white/20">
                <Home className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Topic Management Section */}
              <div className="game-panel p-8 space-y-6">
                <h3 className="text-xl font-black flex items-center gap-2">
                  <Settings className="w-5 h-5" /> MANAGE TOPICS
                </h3>
                
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="New topic..."
                    value={newTopicInput}
                    onChange={e => setNewTopicInput(e.target.value)}
                    className="flex-1 bg-slate-900 border-2 border-white/10 rounded-xl p-2 text-sm font-bold outline-none focus:border-game-purple"
                  />
                  <button 
                    onClick={addTopic}
                    className="p-2 bg-game-purple rounded-xl hover:scale-105 transition-all"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                  {availableTopics.map(t => (
                    <div key={`manage-topic-${t}`} className="flex items-center justify-between bg-slate-900 p-3 rounded-xl border border-white/5 group">
                      <span className="font-bold text-sm">{t}</span>
                      <button 
                        onClick={() => removeTopic(t)}
                        className="text-white/20 hover:text-game-red transition-all opacity-0 group-hover:opacity-100"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Upload Section */}
              <div className="game-panel p-8 space-y-6">
                <h3 className="text-xl font-black flex items-center gap-2">
                  <Upload className="w-5 h-5" /> UPLOAD PDF
                </h3>
                <div className="border-4 border-dashed border-white/10 rounded-3xl p-12 flex flex-col items-center justify-center text-center hover:border-game-purple transition-all cursor-pointer relative">
                  <input type="file" accept=".pdf" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                  <Plus className="w-12 h-12 text-white/20 mb-4" />
                  <p className="font-bold text-white/40">Drag & drop or click to upload exercises</p>
                </div>

                <div className="pt-6 border-t border-white/5">
                  <h3 className="text-xl font-black flex items-center gap-2 mb-4">
                    <Zap className="w-5 h-5 text-game-yellow" /> AI GENERATOR
                  </h3>
                  <button 
                    onClick={async () => {
                      if (!gameState.topic) return;
                      const newEx: Exercise = {
                        id: Math.random().toString(36).substr(2, 9),
                        topic: gameState.topic,
                        level: gameState.level,
                        questions: [], // In real app, generate multiple
                        fileName: 'AI Generated'
                      };
                      const updated = [...exercises, newEx];
                      setExercises(updated);
                      localStorage.setItem('edugames_exercises', JSON.stringify(updated));
                    }}
                    className="w-full py-4 bg-game-yellow text-black font-black rounded-2xl shadow-[0_4px_0_#B8860B] hover:translate-y-[2px] hover:shadow-[0_2px_0_#B8860B] transition-all"
                  >
                    GENERATE EXERCISE
                  </button>
                </div>
              </div>

              {/* Exercises List */}
              <div className="md:col-span-2 game-panel p-8">
                <h3 className="text-xl font-black mb-6 flex items-center gap-2">
                  <FileText className="w-5 h-5" /> SAVED EXERCISES
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {exercises.length > 0 ? exercises.map((ex, i) => (
                    <button 
                      key={`${ex.id}-${i}`}
                      onClick={() => {
                        setGameState(prev => ({ ...prev, topic: ex.topic, level: ex.level }));
                        startGame();
                      }}
                      className="bg-slate-900 p-6 rounded-2xl border-2 border-white/5 hover:border-game-purple transition-all text-left flex items-center justify-between group"
                    >
                      <div>
                        <p className="text-xs font-black text-game-purple uppercase mb-1">{ex.level}</p>
                        <p className="text-xl font-black">{ex.topic}</p>
                        {ex.fileName && <p className="text-xs text-white/20 mt-2">{ex.fileName}</p>}
                      </div>
                      <ChevronRight className="w-6 h-6 text-white/20 group-hover:text-game-purple transition-all" />
                    </button>
                  )) : (
                    <div className="col-span-full py-20 text-center text-white/20 font-black italic">
                      NO EXERCISES SAVED YET
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Assistant Floating Button */}
      <div className="fixed bottom-4 right-4 z-[60]">
        <AnimatePresence>
          {isChatOpen && (
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              className="absolute bottom-20 right-0 w-80 h-96 bg-slate-900 border-2 border-game-purple rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="p-4 bg-game-purple text-white font-black flex justify-between items-center">
                <span>AI ASSISTANT</span>
                <button onClick={() => setIsChatOpen(false)} className="hover:bg-white/20 p-1 rounded-lg transition-all">
                  <XCircle className="w-5 h-5" />
                </button>
              </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {chatHistory.length === 0 && (
                    <p key="chat-empty" className="text-white/40 text-sm italic text-center py-10">Ask me anything about English or the game!</p>
                  )}
                  {chatHistory.map((msg, i) => (
                    <div key={`chat-msg-${i}-${msg.role}`} className={cn(
                      "p-3 rounded-2xl max-w-[85%] text-sm font-bold",
                      msg.role === 'user' ? "bg-game-blue text-white ml-auto" : "bg-white/10 text-white"
                    )}>
                      {msg.text}
                    </div>
                  ))}
                  {isChatLoading && <div key="chat-loading" className="animate-pulse text-game-purple font-black text-xs">AI IS THINKING...</div>}
                </div>
              <form onSubmit={handleChat} className="p-4 border-t border-white/5 flex gap-2">
                <input 
                  type="text" 
                  value={chatMessage}
                  onChange={e => setChatMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-slate-800 border-2 border-white/10 rounded-xl p-2 text-sm outline-none focus:border-game-purple"
                />
                <button type="submit" className="p-2 bg-game-purple rounded-xl hover:scale-105 transition-all">
                  <ChevronRight className="w-5 h-5" />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
        <button 
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="w-16 h-16 bg-game-purple rounded-full shadow-xl flex items-center justify-center hover:scale-110 transition-all active:scale-95 border-4 border-white/10"
        >
          <Zap className="w-8 h-8 text-white fill-current" />
        </button>
      </div>
    </div>
  );
}
