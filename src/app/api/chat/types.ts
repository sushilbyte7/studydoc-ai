import type { Language } from "@/lib/types";

export type { Language };

export interface ScoredLike {
  chunkId: string;
  docId: string;
  docName: string;
  page: number;
  score: number;
  text: string;
}
