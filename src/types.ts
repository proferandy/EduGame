export type Level = 
  | 'Cuarto NP' | 'Quinto NP' | 'Sexto NP'
  | '1ero NS' | '2do NS' | '3ero NS' 
  | '4to NS' | '5to NS' | '6to NS';

export type ExerciseType = 
  | 'Multiple Choice' 
  | 'Complete Sentences' 
  | 'Vocabulary with Images' 
  | 'Unscramble' 
  | 'Fill in the blanks';

export interface Question {
  id: string;
  type: ExerciseType;
  question: string;
  options?: string[]; // For Multiple Choice
  correctAnswer: string;
  imageUrl?: string; // For Vocabulary with Images
}

export interface Activity {
  id: string;
  name: string;
  type: ExerciseType;
  level: Level;
  questions: Question[];
}

export interface Lesson {
  id: string;
  name: string;
  activities: Activity[];
}

export interface Module {
  id: string;
  name: string;
  lessons: Lesson[];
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
  selectedModuleId?: string;
  selectedLessonId?: string;
  selectedActivityId?: string;
}
