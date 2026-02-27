export enum Language {
  ENGLISH = 'English',
  CHINESE = 'Chinese (Mandarin)',
  SPANISH = 'Spanish',
  FRENCH = 'French',
  GERMAN = 'German',
  ITALIAN = 'Italian',
  JAPANESE = 'Japanese',
  KOREAN = 'Korean',
  RUSSIAN = 'Russian',
  PORTUGUESE = 'Portuguese',
  ARABIC = 'Arabic'
}

export interface ExampleSentence {
  target: string;
  native: string;
}

export interface WordData {
  id: string; // Unique ID for storage
  term: string;
  phonetic?: string; // Optional phonetic guide
  nativeDefinition: string;
  examples: ExampleSentence[];
  chattyExplanation: string; // The "fun friend" explanation
  imageUrl?: string; // Base64 data
  createdAt: number;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export type ViewState = 'onboarding' | 'search' | 'result' | 'notebook' | 'flashcards' | 'story';

export interface UserSettings {
  nativeLang: Language;
  targetLang: Language;
}