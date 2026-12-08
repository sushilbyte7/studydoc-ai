export interface DocPage {
  page: number;
  text: string;
}

export interface Chunk {
  id: string;
  docId: string;
  page: number;
  index: number;
  text: string;
}

export interface StudyDoc {
  id: string;
  name: string;
  kind: "pdf" | "txt" | "md" | "sample";
  pages: DocPage[];
  chunks: Chunk[];
  words: number;
  createdAt: number;
}

export interface Source {
  chunkId: string;
  docId: string;
  docName: string;
  page: number;
  score: number;
  text: string;
}

export type AnswerMode = "ai" | "extractive";
export type Language = "auto" | "en" | "hi";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  mode?: AnswerMode;
  ts: number;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  page: number;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  page: number;
}

export interface SummaryResult {
  points: { text: string; page: number }[];
  mode: AnswerMode;
}
