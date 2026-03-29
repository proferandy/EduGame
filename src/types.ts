export type Level = 'A1' | 'A2' | 'B1' | 'B2';

export interface Question {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
}

export interface Exercise {
  id: string;
  topic: string;
  level: Level;
  questions: Question[];
  fileName?: string;
}

export interface Team {
  name: string;
  score: number;
  currentQuestion: Question | null;
  nextQuestion: Question | null;
  feedback: string | null;
  lastResponseTime: number | null;
}

export interface GameState {
  isStarted: boolean;
  topic: string;
  level: Level;
  team1: Team;
  team2: Team;
  ropePosition: number; // -100 to 100
  timer: number;
  isPaused: boolean;
  winner: string | null;
}
