import { NextResponse } from "next/server";
import { geminiGenerate, resolveKey, resolveModel } from "@/lib/gemini";
import {
  buildDoc,
  extractiveSummary,
  makeFlashcards,
  makeQuiz,
} from "@/lib/text";
import type { DocPage, Flashcard, QuizQuestion } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

type StudyKind = "summary" | "flashcards" | "quiz";

interface StudyBody {
  kind?: StudyKind;
  name?: string;
  pages?: DocPage[];
}

function docText(pages: DocPage[], limit = 24000): string {
  const joined = pages
    .map((p) => `[Page ${p.page}]\n${p.text}`)
    .join("\n\n");
  return joined.length > limit ? joined.slice(0, limit) : joined;
}

function parseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw.replace(/^```(?:json)?/m, "").replace(/```$/m, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  let body: StudyBody;
  try {
    body = (await req.json()) as StudyBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const kind = body.kind;
  if (kind !== "summary" && kind !== "flashcards" && kind !== "quiz") {
    return NextResponse.json(
      { error: "kind must be summary, flashcards or quiz." },
      { status: 400 },
    );
  }
  const pages = Array.isArray(body.pages)
    ? body.pages.filter(
        (p) => typeof p?.page === "number" && typeof p?.text === "string",
      )
    : [];
  if (pages.length === 0) {
    return NextResponse.json(
      { error: "No document pages were provided." },
      { status: 400 },
    );
  }
  const doc = buildDoc("study-doc", body.name ?? "Document", "txt", pages);
  const apiKey = resolveKey(req.headers.get("x-gemini-key"));

  const algorithmic = () => {
    if (kind === "summary") {
      return { points: extractiveSummary(doc), mode: "extractive" as const };
    }
    if (kind === "flashcards") {
      return { cards: makeFlashcards(doc), mode: "extractive" as const };
    }
    return { questions: makeQuiz(doc), mode: "extractive" as const };
  };

  if (!apiKey) return NextResponse.json(algorithmic());

  const text = docText(pages);
  const prompts: Record<StudyKind, string> = {
    summary: `Summarise the study document below into 6-9 key points for a student revising before an exam. Use ONLY the document. Return JSON: {"points":[{"text":"...","page":1}]} where page is the page number the point comes from.\n\nDOCUMENT:\n${text}`,
    flashcards: `Create 12 flashcards from the study document below for exam revision. Use ONLY the document. Front = a clear question, back = the answer in 1-2 sentences. Return JSON: {"cards":[{"front":"...","back":"...","page":1}]}\n\nDOCUMENT:\n${text}`,
    quiz: `Create 8 multiple-choice questions from the study document below. Use ONLY the document. Each question has exactly 4 options, one correct. Return JSON: {"questions":[{"question":"...","options":["a","b","c","d"],"answerIndex":0,"explanation":"why, citing the document","page":1}]}\n\nDOCUMENT:\n${text}`,
  };

  try {
    const raw = await geminiGenerate(apiKey, prompts[kind], {
      json: true,
      temperature: 0.4,
    });
    if (kind === "summary") {
      const parsed = parseJson<{ points?: { text: string; page: number }[] }>(raw);
      const points = (parsed?.points ?? []).filter(
        (p) => typeof p?.text === "string" && p.text.trim(),
      );
      if (points.length === 0) throw new Error("Empty AI summary");
      return NextResponse.json({
        points: points.map((p) => ({
          text: p.text,
          page: typeof p.page === "number" ? p.page : 1,
        })),
        mode: "ai",
        model: resolveModel(),
      });
    }
    if (kind === "flashcards") {
      const parsed = parseJson<{ cards?: Partial<Flashcard>[] }>(raw);
      const cards = (parsed?.cards ?? [])
        .filter((c) => c?.front && c?.back)
        .map((c, i) => ({
          id: `fc-ai-${i}`,
          front: String(c.front),
          back: String(c.back),
          page: typeof c.page === "number" ? c.page : 1,
        }));
      if (cards.length === 0) throw new Error("Empty AI flashcards");
      return NextResponse.json({ cards, mode: "ai", model: resolveModel() });
    }
    const parsed = parseJson<{ questions?: Partial<QuizQuestion>[] }>(raw);
    const questions = (parsed?.questions ?? [])
      .filter(
        (q) =>
          q?.question &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          typeof q.answerIndex === "number" &&
          q.answerIndex >= 0 &&
          q.answerIndex < 4,
      )
      .map((q, i) => ({
        id: `q-ai-${i}`,
        question: String(q.question),
        options: (q.options as string[]).map(String),
        answerIndex: q.answerIndex as number,
        explanation: String(q.explanation ?? ""),
        page: typeof q.page === "number" ? q.page : 1,
      }));
    if (questions.length === 0) throw new Error("Empty AI quiz");
    return NextResponse.json({ questions, mode: "ai", model: resolveModel() });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Gemini unavailable";
    return NextResponse.json({
      ...algorithmic(),
      warning: `AI generation failed (${reason}). Showing built-in generation instead.`,
    });
  }
}
