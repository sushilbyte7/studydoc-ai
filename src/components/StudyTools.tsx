"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AnswerMode,
  Flashcard,
  QuizQuestion,
  StudyDoc,
  SummaryResult,
} from "@/lib/types";
import {
  CheckIcon,
  ChevronLeft,
  ChevronRight,
  ShuffleIcon,
  SparkIcon,
  XIcon,
} from "./icons";

type Kind = "summary" | "flashcards" | "quiz";

interface Props {
  kind: Kind;
  doc: StudyDoc;
  apiKey: string;
}

async function fetchStudy<T>(
  kind: Kind,
  doc: StudyDoc,
  apiKey: string,
): Promise<T & { mode: AnswerMode; warning?: string }> {
  const res = await fetch("/api/study", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "x-gemini-key": apiKey } : {}),
    },
    body: JSON.stringify({ kind, name: doc.name, pages: doc.pages }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Generation failed.");
  return data;
}

function ModeNote({ mode, warning }: { mode: AnswerMode; warning?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
          mode === "ai"
            ? "bg-teal/15 text-[#2f7a6a] dark:text-teal"
            : "bg-card text-muted"
        }`}
      >
        <SparkIcon className="h-3.5 w-3.5" />
        {mode === "ai"
          ? "Generated with Gemini from your document"
          : "Built-in generation — add a Gemini key in Settings for AI generation"}
      </span>
      {warning && <span className="text-error">{warning}</span>}
    </div>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-muted">
      <span className="flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-2 w-2 animate-pulseDot rounded-full bg-primary"
            style={{ animationDelay: `${i * 0.18}s` }}
          />
        ))}
      </span>
      <span className="text-sm">{label}</span>
    </div>
  );
}

export default function StudyTools({ kind, doc, apiKey }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | undefined>();
  const [mode, setMode] = useState<AnswerMode>("extractive");
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [cards, setCards] = useState<Flashcard[] | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [nonce, setNonce] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (kind === "summary") {
        const data = await fetchStudy<SummaryResult>(kind, doc, apiKey);
        setSummary(data);
        setMode(data.mode);
        setWarning(data.warning);
      } else if (kind === "flashcards") {
        const data = await fetchStudy<{ cards: Flashcard[] }>(kind, doc, apiKey);
        setCards(data.cards);
        setMode(data.mode);
        setWarning(data.warning);
      } else {
        const data = await fetchStudy<{ questions: QuizQuestion[] }>(
          kind,
          doc,
          apiKey,
        );
        setQuestions(data.questions);
        setMode(data.mode);
        setWarning(data.warning);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
    // nonce forces regeneration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, doc.id, apiKey, nonce]);

  useEffect(() => {
    void load();
  }, [load]);

  const regenerate = (
    <button
      onClick={() => setNonce((n) => n + 1)}
      disabled={loading}
      className="rounded-md2 border border-hairline bg-canvas px-3.5 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary disabled:opacity-50"
    >
      Regenerate
    </button>
  );

  if (loading && !summary && !cards && !questions) {
    return (
      <Loading
        label={
          kind === "summary"
            ? "Reading your document and picking key points…"
            : kind === "flashcards"
              ? "Making flashcards from your document…"
              : "Writing quiz questions from your document…"
        }
      />
    );
  }
  if (error) {
    return (
      <div className="rounded-lg2 border border-error/40 bg-error/5 p-5">
        <p className="font-medium text-error">Could not generate this.</p>
        <p className="mt-1 text-sm text-body">{error}</p>
        <button
          onClick={() => setNonce((n) => n + 1)}
          className="mt-4 rounded-md2 bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primaryactive"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fadeUp">
      <div className="flex items-start justify-between gap-3">
        <ModeNote mode={mode} warning={warning} />
        {regenerate}
      </div>
      {kind === "summary" && summary && <SummaryView summary={summary} />}
      {kind === "flashcards" && cards && <FlashcardsView cards={cards} />}
      {kind === "quiz" && questions && <QuizView questions={questions} />}
    </div>
  );
}

function SummaryView({ summary }: { summary: SummaryResult }) {
  if (summary.points.length === 0) {
    return (
      <p className="py-10 text-muted">
        This document is too short to summarise. Upload a longer chapter.
      </p>
    );
  }
  return (
    <div>
      <h2 className="font-serif text-[28px] leading-tight tracking-[-0.3px] text-ink">
        Key points
      </h2>
      <ol className="mt-5 space-y-3">
        {summary.points.map((p, i) => (
          <li
            key={i}
            className="flex gap-4 rounded-lg2 border border-hairline bg-surface p-4 sm:p-5"
          >
            <span className="font-serif text-xl leading-none text-primary">
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="text-[15px] leading-relaxed text-body">
              {p.text}{" "}
              <span className="whitespace-nowrap font-mono text-xs text-muted">
                [p. {p.page}]
              </span>
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function FlashcardsView({ cards }: { cards: Flashcard[] }) {
  const [order, setOrder] = useState<number[]>(() => cards.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [unknown, setUnknown] = useState<Set<string>>(new Set());

  useEffect(() => {
    setOrder(cards.map((_, i) => i));
    setPos(0);
    setFlipped(false);
    setKnown(new Set());
    setUnknown(new Set());
  }, [cards]);

  const card = cards[order[pos]];
  const progress = useMemo(
    () => (cards.length ? Math.round((known.size / cards.length) * 100) : 0),
    [known, cards.length],
  );

  if (cards.length === 0) {
    return (
      <p className="py-10 text-muted">
        No flashcards could be made from this document yet. A chapter with
        definitions works best.
      </p>
    );
  }

  const move = (dir: 1 | -1) => {
    setFlipped(false);
    setPos((p) => (p + dir + cards.length) % cards.length);
  };
  const mark = (isKnown: boolean) => {
    if (!card) return;
    setKnown((prev) => {
      const next = new Set(prev);
      if (isKnown) next.add(card.id);
      else next.delete(card.id);
      return next;
    });
    setUnknown((prev) => {
      const next = new Set(prev);
      if (!isKnown) next.add(card.id);
      else next.delete(card.id);
      return next;
    });
    move(1);
  };
  const shuffle = () => {
    const a = cards.map((_, i) => i);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    setOrder(a);
    setPos(0);
    setFlipped(false);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-[28px] leading-tight tracking-[-0.3px] text-ink">
          Flashcards
        </h2>
        <button
          onClick={shuffle}
          className="inline-flex items-center gap-2 rounded-md2 border border-hairline bg-canvas px-3.5 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary"
        >
          <ShuffleIcon /> Shuffle
        </button>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-[13px] text-muted">
          <span>
            Card {pos + 1} of {cards.length}
          </span>
          <span>
            Known {known.size} · Still learning {unknown.size} · {progress}%
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-card">
          <div
            className="h-full rounded-full bg-teal transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="flip-scene mx-auto mt-6 h-[320px] max-w-[560px] sm:h-[300px]">
        <button
          onClick={() => setFlipped((f) => !f)}
          className={`flip-inner block h-full w-full text-left ${flipped ? "flipped" : ""}`}
          aria-label="Flip flashcard"
        >
          <span className="flip-face flex flex-col rounded-xl2 border border-hairline bg-card p-6 shadow-soft sm:p-8">
            <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-muted">
              Question · p. {card.page}
            </span>
            <span className="mt-4 font-serif text-2xl leading-snug text-ink sm:text-[28px]">
              {card.front}
            </span>
            <span className="mt-auto text-sm text-muted">
              Tap card to reveal answer
            </span>
          </span>
          <span className="flip-face flip-back flex flex-col rounded-xl2 bg-darksurface p-6 shadow-soft sm:p-8">
            <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-[#a09d96]">
              Answer · p. {card.page}
            </span>
            <span className="mt-4 overflow-y-auto text-[17px] leading-relaxed text-[#faf9f5]">
              {card.back}
            </span>
            <span className="mt-auto text-sm text-[#a09d96]">
              Tap card to flip back
            </span>
          </span>
        </button>
      </div>

      <div className="mx-auto mt-6 flex max-w-[560px] items-center justify-between gap-2">
        <button
          onClick={() => move(-1)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition hover:border-primary hover:text-primary"
          aria-label="Previous card"
        >
          <ChevronLeft />
        </button>
        <div className="flex gap-2">
          <button
            onClick={() => mark(false)}
            className="inline-flex items-center gap-1.5 rounded-md2 border border-hairline bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition hover:border-error hover:text-error"
          >
            <XIcon className="h-4 w-4" /> Still learning
          </button>
          <button
            onClick={() => mark(true)}
            className="inline-flex items-center gap-1.5 rounded-md2 bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primaryactive"
          >
            <CheckIcon /> I know this
          </button>
        </div>
        <button
          onClick={() => move(1)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition hover:border-primary hover:text-primary"
          aria-label="Next card"
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

function QuizView({ questions }: { questions: QuizQuestion[] }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setAnswers({});
    setChecked(false);
  }, [questions]);

  if (questions.length === 0) {
    return (
      <p className="py-10 text-muted">
        No quiz questions could be made from this document yet. A chapter with
        definitions and key terms works best.
      </p>
    );
  }

  const answered = Object.keys(answers).length;
  const score = questions.filter((q) => answers[q.id] === q.answerIndex).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-serif text-[28px] leading-tight tracking-[-0.3px] text-ink">
          Quiz yourself
        </h2>
        <p className="text-sm text-muted">
          {answered}/{questions.length} answered
          {checked && (
            <>
              {" · "}
              <span className="font-semibold text-ink">
                Score {score}/{questions.length}
              </span>
            </>
          )}
        </p>
      </div>

      {checked && (
        <div
          className={`mt-5 rounded-lg2 p-5 ${
            score === questions.length
              ? "bg-teal/15"
              : score >= questions.length / 2
                ? "bg-card"
                : "bg-error/10"
          }`}
        >
          <p className="font-serif text-xl text-ink">
            {score === questions.length
              ? "Perfect score. Exam-ready on this chapter."
              : score >= questions.length / 2
                ? "Good going — revise the ones you missed below."
                : "Keep going — re-read the explanations and try again."}
          </p>
        </div>
      )}

      <ol className="mt-6 space-y-5">
        {questions.map((q, qi) => (
          <li
            key={q.id}
            className="rounded-lg2 border border-hairline bg-surface p-5"
          >
            <p className="font-medium leading-relaxed text-ink">
              <span className="mr-2 font-serif text-primary">Q{qi + 1}.</span>
              {q.question}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {q.options.map((opt, oi) => {
                const selected = answers[q.id] === oi;
                const isCorrect = q.answerIndex === oi;
                let cls =
                  "border-hairline bg-canvas text-body hover:border-primary";
                if (checked && isCorrect)
                  cls = "border-teal bg-teal/15 text-ink";
                else if (checked && selected && !isCorrect)
                  cls = "border-error bg-error/10 text-ink";
                else if (selected) cls = "border-primary bg-primary/10 text-ink";
                return (
                  <button
                    key={oi}
                    disabled={checked}
                    onClick={() =>
                      setAnswers((a) => ({ ...a, [q.id]: oi }))
                    }
                    className={`rounded-md2 border px-4 py-3 text-left text-[15px] transition ${cls} disabled:cursor-default`}
                  >
                    <span className="mr-2 font-mono text-xs text-muted">
                      {String.fromCharCode(65 + oi)}
                    </span>
                    {opt}
                    {checked && isCorrect && (
                      <CheckIcon className="ml-2 inline h-4 w-4 text-[#2f7a6a] dark:text-teal" />
                    )}
                    {checked && selected && !isCorrect && (
                      <XIcon className="ml-2 inline h-4 w-4 text-error" />
                    )}
                  </button>
                );
              })}
            </div>
            {checked && (
              <p className="mt-4 rounded-md2 bg-card px-4 py-3 text-sm leading-relaxed text-body">
                {q.explanation}
              </p>
            )}
          </li>
        ))}
      </ol>

      <div className="mt-6 flex gap-3">
        {!checked ? (
          <button
            onClick={() => setChecked(true)}
            disabled={answered === 0}
            className="rounded-md2 bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primaryactive disabled:cursor-not-allowed disabled:bg-creamstrong disabled:text-muted"
          >
            Check answers ({answered}/{questions.length})
          </button>
        ) : (
          <button
            onClick={() => {
              setAnswers({});
              setChecked(false);
            }}
            className="rounded-md2 bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primaryactive"
          >
            Retake quiz
          </button>
        )}
      </div>
    </div>
  );
}
