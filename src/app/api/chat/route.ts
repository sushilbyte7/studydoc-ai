import { NextResponse } from "next/server";
import { geminiGenerate, resolveKey, resolveModel } from "@/lib/gemini";
import { detectLanguage, extractiveAnswer } from "@/lib/text";
import type { Language, ScoredLike } from "./types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatBody {
  question?: string;
  language?: Language;
  sources?: ScoredLike[];
}

export async function POST(req: Request) {
  let body: ChatBody;
  try {
    body = (await req.json()) as ChatBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const question = body.question?.trim();
  if (!question) {
    return NextResponse.json({ error: "Question is empty." }, { status: 400 });
  }
  const sources = Array.isArray(body.sources) ? body.sources.slice(0, 6) : [];
  const language: Language = body.language ?? "auto";
  const lang = detectLanguage(question, language);

  const scored = sources.map((s) => ({
    chunk: {
      id: s.chunkId,
      docId: s.docId,
      page: s.page,
      index: 0,
      text: s.text,
    },
    docName: s.docName,
    score: s.score,
    raw: s.score,
  }));

  const apiKey = resolveKey(req.headers.get("x-gemini-key"));
  const bestScore = scored[0]?.score ?? 0;

  // No key, or nothing relevant retrieved: honest extractive path.
  if (!apiKey || bestScore < 0.18) {
    const { text, found } = extractiveAnswer(question, scored, language);
    return NextResponse.json({
      answer: text,
      mode: "extractive",
      found,
      model: null,
    });
  }

  const context = sources
    .map(
      (s, i) =>
        `[Source ${i + 1} | ${s.docName} | page ${s.page}]\n${s.text}`,
    )
    .join("\n\n---\n\n");
  const langInstruction =
    lang === "hi"
      ? "Answer in Hindi (Devanagari script), simple and clear for a student. Technical terms may stay in English in brackets."
      : "Answer in clear, simple English suitable for a student.";
  const prompt = `You are StudyDoc AI, a study assistant. Answer the student's question ONLY from the document sources below. Rules:
- Use only facts present in the sources. Never add outside knowledge.
- Cite the page for every fact, like [p. 3].
- If the sources do not contain the answer, say exactly that the document does not contain this information, and do not guess.
- ${langInstruction}
- Keep the answer focused: a short explanation, then key points if useful.

SOURCES:
${context}

QUESTION: ${question}`;

  try {
    const answer = await geminiGenerate(apiKey, prompt);
    return NextResponse.json({
      answer,
      mode: "ai",
      found: true,
      model: resolveModel(),
    });
  } catch (err) {
    // Gemini failed (bad key, quota, network): fall back, never dead-end.
    const { text, found } = extractiveAnswer(question, scored, language);
    const reason = err instanceof Error ? err.message : "Gemini unavailable";
    return NextResponse.json({
      answer: text,
      mode: "extractive",
      found,
      model: null,
      warning: `AI mode failed (${reason}). Showing extractive answer instead.`,
    });
  }
}
