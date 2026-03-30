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
import { GameState, Level, Team, Question, Module, Lesson, Activity, ExerciseType } from './types';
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
    level: 'Cuarto NP',
    team1: { name: 'Team Yellow', score: 0, currentQuestion: null, nextQuestion: null, feedback: null, lastResponseTime: null },
    team2: { name: 'Team Blue', score: 0, currentQuestion: null, nextQuestion: null, feedback: null, lastResponseTime: null },
    ropePosition: 0,
    timer: 0,
    isPaused: false,
    winner: null
  });

  const [modules, setModules] = useState<Module[]>(() => {
    const saved = localStorage.getItem('edugames_modules');
    return saved ? JSON.parse(saved) : [];
  });

  const [settingsStep, setSettingsStep] = useState<'modules' | 'activity-type' | 'questions'>('modules');
  const [currentEditingModule, setCurrentEditingModule] = useState<Module | null>(null);
  const [currentEditingLesson, setCurrentEditingLesson] = useState<Lesson | null>(null);
  const [currentEditingActivity, setCurrentEditingActivity] = useState<Activity | null>(null);

  const [newModuleName, setNewModuleName] = useState('');
  const [newLessonName, setNewLessonName] = useState('');
  const [newActivityName, setNewActivityName] = useState('');
  const [newActivityType, setNewActivityType] = useState<ExerciseType>('Multiple Choice');
  const [newActivityLevel, setNewActivityLevel] = useState<Level>('Cuarto NP');

  const [manualQuestion, setManualQuestion] = useState('');
  const [manualAnswer, setManualAnswer] = useState('');
  const [manualOptions, setManualOptions] = useState<string[]>(['', '', '', '']);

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
  const [isModuleSelectorOpen, setIsModuleSelectorOpen] = useState(false);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isPasswordPromptOpen, setIsPasswordPromptOpen] = useState(false);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Game Logic ---
  const fetchNextQuestion = async (teamNum: 1 | 2) => {
    const q = await generateQuestion(gameState.topic, gameState.level);
    const uniqueId = `${q.id || 'q'}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    setGameState(prev => ({
      ...prev,
      [`team${teamNum}`]: { 
        ...prev[`team${teamNum}` as 'team1' | 'team2'], 
        nextQuestion: { 
          id: uniqueId,
          type: 'Multiple Choice',
          question: q.question || 'Loading...',
          options: q.options || ['', '', '', ''],
          correctAnswer: q.correctAnswer || ''
        }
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
    
    const createQ = (q: Partial<Question>, suffix: string) => ({
      id: `${q.id || 'q'}-${suffix}-${now}-${Math.random().toString(36).substr(2, 5)}`,
      type: 'Multiple Choice' as ExerciseType,
      question: q.question || 'Loading...',
      options: q.options || ['', '', '', ''],
      correctAnswer: q.correctAnswer || ''
    });

    setGameState(prev => ({
      ...prev,
      team1: { ...prev.team1, currentQuestion: createQ(q1, 't1'), nextQuestion: createQ(n1, 't1n'), score: 0, lastResponseTime: now },
      team2: { ...prev.team2, currentQuestion: createQ(q2, 't2'), nextQuestion: createQ(n2, 't2n'), score: 0, lastResponseTime: now }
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

  // --- Settings Logic ---
  const addModule = () => {
    if (!newModuleName.trim()) return;
    const newModule: Module = { id: Math.random().toString(36).substr(2, 9), name: newModuleName, lessons: [] };
    const updated = [...modules, newModule];
    setModules(updated);
    localStorage.setItem('edugames_modules', JSON.stringify(updated));
    setNewModuleName('');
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
            <div className="text-center mb-12 relative">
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
                <label className="text-xs font-black text-white/40 uppercase tracking-widest">Select Module / Activity</label>
                <button 
                  onClick={() => setIsModuleSelectorOpen(!isModuleSelectorOpen)}
                  className={cn(
                    "w-full bg-slate-900 border-2 rounded-xl p-3 font-bold text-left flex justify-between items-center transition-all",
                    isModuleSelectorOpen ? "border-game-purple shadow-[0_0_15px_rgba(106,13,173,0.2)]" : "border-white/10 hover:border-white/20"
                  )}
                >
                  <span className={cn("truncate pr-4", gameState.topic ? "text-white" : "text-white/20")}>
                    {gameState.topic || "Choose from your modules..."}
                  </span>
                  <ChevronRight className={cn("w-5 h-5 transition-transform shrink-0", isModuleSelectorOpen ? "rotate-90 text-game-purple" : "text-white/20")} />
                </button>
                
                <AnimatePresence>
                  {isModuleSelectorOpen && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border-2 border-white/10 rounded-2xl p-4 z-50 shadow-2xl max-h-80 overflow-y-auto custom-scrollbar"
                    >
                      {modules.length === 0 ? (
                        <div className="text-center py-8">
                          <p className="text-sm text-white/20 font-black mb-4">NO MODULES CREATED</p>
                          <button 
                            onClick={() => {
                              setView('teacher');
                              setIsModuleSelectorOpen(false);
                            }}
                            className="text-xs font-black text-game-purple hover:underline"
                          >
                            GO TO SETTINGS TO CREATE ONE
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {modules.map(module => (
                            <div key={`sel-mod-${module.id}`} className="space-y-2">
                              <p className="text-[10px] font-black text-game-yellow uppercase tracking-widest px-2">{module.name}</p>
                              {module.lessons.map(lesson => (
                                <div key={`sel-les-${lesson.id}`} className="pl-2 space-y-1">
                                  <p className="text-[9px] font-bold text-white/20 uppercase px-2">{lesson.name}</p>
                                  {lesson.activities.map(activity => (
                                    <button
                                      key={`sel-act-${activity.id}`}
                                      onClick={() => {
                                        setGameState(prev => ({ 
                                          ...prev, 
                                          topic: activity.name, 
                                          level: activity.level 
                                        }));
                                        setIsModuleSelectorOpen(false);
                                      }}
                                      className={cn(
                                        "w-full flex items-center justify-between p-3 rounded-xl border-2 transition-all text-sm font-bold",
                                        gameState.topic === activity.name 
                                          ? "bg-game-purple/10 border-game-purple text-white" 
                                          : "bg-slate-900 border-transparent text-white/40 hover:bg-white/5 hover:border-white/10"
                                      )}
                                    >
                                      <span>{activity.name}</span>
                                      <span className="text-[10px] opacity-40">{activity.type}</span>
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-black text-white/40 uppercase tracking-widest">Nivel Primario</label>
                  <select 
                    value={gameState.level.endsWith('NP') ? gameState.level : ''}
                    onChange={e => setGameState(prev => ({ ...prev, level: e.target.value as Level }))}
                    className={cn(
                      "w-full bg-slate-900 border-2 rounded-xl p-3 font-bold outline-none appearance-none cursor-pointer transition-all",
                      gameState.level.endsWith('NP') ? "border-game-purple text-white" : "border-white/10 text-white/40"
                    )}
                  >
                    <option value="" disabled>Seleccionar...</option>
                    <option value="Cuarto NP">Cuarto NP</option>
                    <option value="Quinto NP">Quinto NP</option>
                    <option value="Sexto NP">Sexto NP</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-white/40 uppercase tracking-widest">Nivel Secundario</label>
                  <select 
                    value={gameState.level.endsWith('NS') ? gameState.level : ''}
                    onChange={e => setGameState(prev => ({ ...prev, level: e.target.value as Level }))}
                    className={cn(
                      "w-full bg-slate-900 border-2 rounded-xl p-3 font-bold outline-none appearance-none cursor-pointer transition-all",
                      gameState.level.endsWith('NS') ? "border-game-purple text-white" : "border-white/10 text-white/40"
                    )}
                  >
                    <option value="" disabled>Seleccionar...</option>
                    <option value="1ero NS">1ero NS</option>
                    <option value="2do NS">2do NS</option>
                    <option value="3ero NS">3ero NS</option>
                    <option value="4to NS">4to NS</option>
                    <option value="5to NS">5to NS</option>
                    <option value="6to NS">6to NS</option>
                  </select>
                </div>
              </div>

              <button 
                onClick={startGame}
                className="w-full py-6 bg-game-green text-2xl font-black rounded-3xl shadow-[0_8px_0_#228B22] hover:translate-y-[4px] hover:shadow-[0_4px_0_#228B22] transition-all flex items-center justify-center gap-3"
              >
                <Play className="w-8 h-8 fill-current" />
                START GAME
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
            className="flex-1 flex flex-col p-8 overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => {
                    if (settingsStep === 'questions') setSettingsStep('activity-type');
                    else if (settingsStep === 'activity-type') setSettingsStep('modules');
                    else setView('setup');
                  }} 
                  className="p-3 bg-white/5 rounded-xl hover:bg-white/10 transition-all"
                >
                  <Home className="w-6 h-6" />
                </button>
                <h2 className="text-4xl font-black text-game-purple flex items-center gap-4">
                  <Settings className="w-10 h-10" />
                  SETTINGS
                </h2>
              </div>
              
              {/* Breadcrumbs */}
              <div className="flex items-center gap-2 text-sm font-bold text-white/40">
                <span className={cn(settingsStep === 'modules' && "text-game-purple")}>Modules</span>
                <ChevronRight className="w-4 h-4" />
                <span className={cn(settingsStep === 'activity-type' && "text-game-purple")}>Activity Type</span>
                <ChevronRight className="w-4 h-4" />
                <span className={cn(settingsStep === 'questions' && "text-game-purple")}>Questions</span>
              </div>
            </div>

            <div className="max-w-4xl mx-auto w-full">
              {settingsStep === 'modules' && (
                <div className="space-y-8">
                  {/* Module Creation */}
                  <div className="game-panel p-8 space-y-6">
                    <h3 className="text-2xl font-black flex items-center gap-2 text-game-yellow">
                      <Plus className="w-6 h-6" /> ADD NEW MODULE
                    </h3>
                    <div className="flex gap-4">
                      <input 
                        type="text" 
                        placeholder="Module name (e.g., Unit 1: Greetings)"
                        value={newModuleName}
                        onChange={e => setNewModuleName(e.target.value)}
                        className="flex-1 bg-slate-900 border-2 border-white/10 rounded-2xl p-4 font-bold outline-none focus:border-game-purple"
                      />
                      <button 
                        onClick={() => {
                          if (!newModuleName.trim()) return;
                          const newModule: Module = { id: Math.random().toString(36).substr(2, 9), name: newModuleName, lessons: [] };
                          const updated = [...modules, newModule];
                          setModules(updated);
                          localStorage.setItem('edugames_modules', JSON.stringify(updated));
                          setNewModuleName('');
                        }}
                        className="px-8 bg-game-purple rounded-2xl font-black hover:scale-105 transition-all"
                      >
                        CREATE
                      </button>
                    </div>
                  </div>

                  {/* Modules List */}
                  <div className="grid grid-cols-1 gap-4">
                    {modules.map(module => (
                      <div key={module.id} className="game-panel p-6 border-2 border-white/5 hover:border-game-purple/30 transition-all">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-xl font-black text-white">{module.name}</h4>
                          <button 
                            onClick={() => {
                              const updated = modules.filter(m => m.id !== module.id);
                              setModules(updated);
                              localStorage.setItem('edugames_modules', JSON.stringify(updated));
                            }}
                            className="text-white/20 hover:text-game-red transition-all"
                          >
                            <XCircle className="w-5 h-5" />
                          </button>
                        </div>
                        
                        {/* Lessons in Module */}
                        <div className="space-y-3 pl-6 border-l-2 border-white/10">
                          {module.lessons.map(lesson => (
                            <div key={lesson.id} className="flex items-center justify-between bg-white/5 p-4 rounded-xl">
                              <span className="font-bold">{lesson.name}</span>
                              <div className="flex gap-2">
                                <button 
                                  onClick={() => {
                                    setCurrentEditingModule(module);
                                    setCurrentEditingLesson(lesson);
                                    setSettingsStep('activity-type');
                                  }}
                                  className="px-4 py-2 bg-game-blue text-xs font-black rounded-lg hover:scale-105 transition-all"
                                >
                                  ADD ACTIVITY
                                </button>
                                <button 
                                  onClick={() => {
                                    const updated = modules.map(m => m.id === module.id ? { ...m, lessons: m.lessons.filter(l => l.id !== lesson.id) } : m);
                                    setModules(updated);
                                    localStorage.setItem('edugames_modules', JSON.stringify(updated));
                                  }}
                                  className="p-2 text-white/20 hover:text-game-red"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                          
                          {/* Add Lesson Input */}
                          <div className="flex gap-2 pt-2">
                            <input 
                              type="text" 
                              placeholder="New lesson name..."
                              className="flex-1 bg-slate-900 border border-white/10 rounded-lg p-2 text-xs font-bold outline-none focus:border-game-blue"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const name = (e.target as HTMLInputElement).value;
                                  if (!name.trim()) return;
                                  const newLesson: Lesson = { id: Math.random().toString(36).substr(2, 9), name, activities: [] };
                                  const updated = modules.map(m => m.id === module.id ? { ...m, lessons: [...m.lessons, newLesson] } : m);
                                  setModules(updated);
                                  localStorage.setItem('edugames_modules', JSON.stringify(updated));
                                  (e.target as HTMLInputElement).value = '';
                                }
                              }}
                            />
                            <span className="text-[10px] text-white/20 flex items-center">Press Enter</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {settingsStep === 'activity-type' && (
                <div className="space-y-8">
                  <div className="game-panel p-8 text-center">
                    <h3 className="text-2xl font-black mb-2">CREATE ACTIVITY</h3>
                    <p className="text-white/40 font-bold mb-8">Module: {currentEditingModule?.name} / Lesson: {currentEditingLesson?.name}</p>
                    
                    <div className="space-y-6 max-w-md mx-auto">
                      <div className="space-y-2 text-left">
                        <label className="text-xs font-black text-white/40 uppercase tracking-widest">Activity Name</label>
                        <input 
                          type="text" 
                          placeholder="e.g., Vocabulary Quiz"
                          value={newActivityName}
                          onChange={e => setNewActivityName(e.target.value)}
                          className="w-full bg-slate-900 border-2 border-white/10 rounded-2xl p-4 font-bold outline-none focus:border-game-purple"
                        />
                      </div>

                      <div className="space-y-2 text-left">
                        <label className="text-xs font-black text-white/40 uppercase tracking-widest">Exercise Type</label>
                        <div className="grid grid-cols-1 gap-2">
                          {(['Multiple Choice', 'Complete Sentences', 'Vocabulary with Images', 'Unscramble', 'Fill in the blanks'] as ExerciseType[]).map(type => (
                            <button
                              key={type}
                              onClick={() => setNewActivityType(type)}
                              className={cn(
                                "p-4 rounded-xl font-bold border-2 text-left transition-all flex justify-between items-center",
                                newActivityType === type ? "bg-game-purple border-white" : "bg-slate-900 border-white/10 text-white/40"
                              )}
                            >
                              {type}
                              {newActivityType === type && <CheckCircle2 className="w-5 h-5" />}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 text-left">
                        <label className="text-xs font-black text-white/40 uppercase tracking-widest">Select Grade (Level)</label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['Cuarto NP', 'Quinto NP', 'Sexto NP', '1ero NS', '2do NS', '3ero NS', '4to NS', '5to NS', '6to NS'] as Level[]).map(level => (
                            <button
                              key={level}
                              onClick={() => setNewActivityLevel(level)}
                              className={cn(
                                "p-2 rounded-xl font-bold border-2 text-xs transition-all",
                                newActivityLevel === level ? "bg-game-purple border-white" : "bg-slate-900 border-white/10 text-white/40"
                              )}
                            >
                              {level}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button 
                        onClick={() => {
                          if (!newActivityName.trim()) return;
                          const newActivity: Activity = { 
                            id: Math.random().toString(36).substr(2, 9), 
                            name: newActivityName, 
                            type: newActivityType, 
                            level: newActivityLevel,
                            questions: [] 
                          };
                          setCurrentEditingActivity(newActivity);
                          setSettingsStep('questions');
                        }}
                        className="w-full py-6 bg-game-green text-xl font-black rounded-2xl shadow-[0_4px_0_#228B22] hover:translate-y-[2px] transition-all"
                      >
                        NEXT: ADD QUESTIONS
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {settingsStep === 'questions' && (
                <div className="space-y-8">
                  <div className="game-panel p-8">
                    <div className="flex justify-between items-center mb-8">
                      <div>
                        <h3 className="text-2xl font-black text-game-yellow">ADD QUESTIONS</h3>
                        <p className="text-white/40 font-bold">Activity: {currentEditingActivity?.name} ({currentEditingActivity?.type})</p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={async () => {
                            // AI Generation logic
                            setIsChatLoading(true);
                            try {
                              const { generateQuestion } = await import('./services/geminiService');
                              const q = await generateQuestion(
                                currentEditingActivity?.name || 'English', 
                                currentEditingActivity?.level || gameState.level,
                                currentEditingActivity?.type
                              );
                              const newQ: Question = {
                                id: Math.random().toString(36).substr(2, 9),
                                type: currentEditingActivity?.type || 'Multiple Choice',
                                question: q.question || 'New Question',
                                options: q.options,
                                correctAnswer: q.correctAnswer || ''
                              };
                              setCurrentEditingActivity(prev => prev ? { ...prev, questions: [...prev.questions, newQ] } : null);
                            } catch (e) {
                              console.error(e);
                            } finally {
                              setIsChatLoading(false);
                            }
                          }}
                          className="px-6 py-3 bg-game-yellow text-black font-black rounded-xl hover:scale-105 transition-all flex items-center gap-2"
                        >
                          <Zap className="w-5 h-5 fill-current" /> CREATE WITH IA
                        </button>
                      </div>
                    </div>

                    {/* Manual Question Form */}
                    <div className="bg-white/5 p-6 rounded-2xl space-y-4 mb-8">
                      <div className="space-y-2">
                        <label className="text-xs font-black text-white/40 uppercase tracking-widest">Question Text</label>
                        <input 
                          type="text" 
                          value={manualQuestion}
                          onChange={e => setManualQuestion(e.target.value)}
                          className="w-full bg-slate-900 border-2 border-white/10 rounded-xl p-3 font-bold outline-none focus:border-game-purple"
                        />
                      </div>
                      
                      {currentEditingActivity?.type === 'Multiple Choice' && (
                        <div className="grid grid-cols-2 gap-4">
                          {manualOptions.map((opt, i) => (
                            <div key={`opt-input-${i}`} className="space-y-1">
                              <label className="text-[10px] font-black text-white/20 uppercase">Option {i + 1}</label>
                              <input 
                                type="text" 
                                value={opt}
                                onChange={e => {
                                  const updated = [...manualOptions];
                                  updated[i] = e.target.value;
                                  setManualOptions(updated);
                                }}
                                className="w-full bg-slate-900 border border-white/10 rounded-lg p-2 text-sm font-bold outline-none focus:border-game-blue"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        <label className="text-xs font-black text-white/40 uppercase tracking-widest">Correct Answer</label>
                        <input 
                          type="text" 
                          value={manualAnswer}
                          onChange={e => setManualAnswer(e.target.value)}
                          className="w-full bg-slate-900 border-2 border-white/10 rounded-xl p-3 font-bold outline-none focus:border-game-green"
                        />
                      </div>

                      <button 
                        onClick={() => {
                          if (!manualQuestion.trim() || !manualAnswer.trim()) return;
                          const newQ: Question = {
                            id: Math.random().toString(36).substr(2, 9),
                            type: currentEditingActivity?.type || 'Multiple Choice',
                            question: manualQuestion,
                            options: currentEditingActivity?.type === 'Multiple Choice' ? manualOptions : undefined,
                            correctAnswer: manualAnswer
                          };
                          setCurrentEditingActivity(prev => prev ? { ...prev, questions: [...prev.questions, newQ] } : null);
                          setManualQuestion('');
                          setManualAnswer('');
                          setManualOptions(['', '', '', '']);
                        }}
                        className="w-full py-4 bg-white/10 rounded-xl font-black hover:bg-white/20 transition-all"
                      >
                        ADD TO LIST
                      </button>
                    </div>

                    {/* Questions List */}
                    <div className="space-y-4">
                      <h4 className="text-lg font-black text-white/40">ADDED QUESTIONS ({currentEditingActivity?.questions.length})</h4>
                      {currentEditingActivity?.questions.map((q, i) => (
                        <div key={q.id} className="flex items-center justify-between bg-slate-900 p-4 rounded-xl border border-white/5">
                          <div>
                            <span className="text-xs text-game-purple font-black mr-2">#{i + 1}</span>
                            <span className="font-bold">{q.question}</span>
                            <p className="text-[10px] text-game-green font-black mt-1">ANS: {q.correctAnswer}</p>
                          </div>
                          <button 
                            onClick={() => {
                              setCurrentEditingActivity(prev => prev ? { ...prev, questions: prev.questions.filter(item => item.id !== q.id) } : null);
                            }}
                            className="text-white/20 hover:text-game-red"
                          >
                            <XCircle className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="mt-12 pt-8 border-t border-white/10 flex gap-4">
                      <button 
                        onClick={() => setSettingsStep('activity-type')}
                        className="flex-1 py-4 bg-white/5 rounded-2xl font-black hover:bg-white/10 transition-all"
                      >
                        CANCEL
                      </button>
                      <button 
                        onClick={() => {
                          if (!currentEditingActivity || !currentEditingModule || !currentEditingLesson) return;
                          
                          const updatedModules = modules.map(m => {
                            if (m.id === currentEditingModule.id) {
                              return {
                                ...m,
                                lessons: m.lessons.map(l => {
                                  if (l.id === currentEditingLesson.id) {
                                    return {
                                      ...l,
                                      activities: [...l.activities, currentEditingActivity]
                                    };
                                  }
                                  return l;
                                })
                              };
                            }
                            return m;
                          });

                          setModules(updatedModules);
                          localStorage.setItem('edugames_modules', JSON.stringify(updatedModules));
                          
                          // Reset and go back
                          setSettingsStep('modules');
                          setCurrentEditingModule(null);
                          setCurrentEditingLesson(null);
                          setCurrentEditingActivity(null);
                          setNewActivityName('');
                        }}
                        className="flex-[2] py-4 bg-game-purple rounded-2xl font-black shadow-[0_4px_0_#6A0DAD] hover:translate-y-[2px] transition-all"
                      >
                        SAVE ACTIVITY & FINISH
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Assistant Floating Button */}
      <div className="fixed bottom-4 right-4 z-[60]">
        <AnimatePresence>
          {isPasswordPromptOpen && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="absolute bottom-40 right-0 w-64 bg-slate-900 border-2 border-game-purple rounded-2xl shadow-2xl p-6 flex flex-col gap-4 z-[70]"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-game-purple uppercase tracking-widest">Admin Access</span>
                <button onClick={() => {
                  setIsPasswordPromptOpen(false);
                  setAdminCodeInput('');
                  setPasswordError(false);
                }}>
                  <XCircle className="w-4 h-4 text-white/20 hover:text-white" />
                </button>
              </div>
              <div className="space-y-2">
                <input 
                  type="password"
                  placeholder="Enter code..."
                  value={adminCodeInput}
                  onChange={e => {
                    setAdminCodeInput(e.target.value);
                    setPasswordError(false);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      if (adminCodeInput === "ALi") {
                        setView('teacher');
                        setIsPasswordPromptOpen(false);
                        setAdminCodeInput('');
                      } else {
                        setPasswordError(true);
                      }
                    }
                  }}
                  className={cn(
                    "w-full bg-slate-800 border-2 rounded-xl p-2 text-sm font-bold outline-none transition-all",
                    passwordError ? "border-game-red animate-shake" : "border-white/10 focus:border-game-purple"
                  )}
                  autoFocus
                />
                {passwordError && <p className="text-[10px] text-game-red font-bold text-center">Incorrect Code</p>}
              </div>
              <button 
                onClick={() => {
                  if (adminCodeInput === "ALi") {
                    setView('teacher');
                    setIsPasswordPromptOpen(false);
                    setAdminCodeInput('');
                  } else {
                    setPasswordError(true);
                  }
                }}
                className="w-full py-2 bg-game-purple rounded-xl text-xs font-black hover:scale-105 transition-all"
              >
                UNLOCK
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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

        {view !== 'teacher' && (
          <div className="flex flex-col gap-3 items-center">
            <button 
              onClick={() => setIsPasswordPromptOpen(!isPasswordPromptOpen)}
              className="w-12 h-12 bg-white/5 hover:bg-white/10 rounded-full flex items-center justify-center transition-all group border-2 border-white/10"
              title="Ajustes"
            >
              <Settings className="w-6 h-6 text-white/40 group-hover:text-game-yellow group-hover:rotate-90 transition-all duration-500" />
            </button>
            
            <button 
              onClick={() => setIsChatOpen(!isChatOpen)}
              className="w-16 h-16 bg-game-purple rounded-full shadow-xl flex items-center justify-center hover:scale-110 transition-all active:scale-95 border-4 border-white/10"
            >
              <Zap className="w-8 h-8 text-white fill-current" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
