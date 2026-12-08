import type {
  Chunk,
  DocPage,
  Flashcard,
  Language,
  QuizQuestion,
  Source,
  StudyDoc,
} from "./types";

/* ------------------------------------------------------------------ */
/* Tokenisation                                                        */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set(
  (
    "the a an and or of to in is are was were be been being for on with as at by from " +
    "it its this that these those i you he she we they what which who whom when where why how " +
    "do does did can could should would will shall may might must not no yes if then than so such " +
    "into over under between about after before during each other more most many much own same too very " +
    "hai hain ka ki ke ko me mein se par aur ya kya kyun kaise kab kahan kaun ye yeh woh is us ek bhi " +
    "hota hoti hote raha rahi kar karke liye wala wali"
  ).split(/\s+/),
);

/** Hindi (Devanagari) study terms -> English equivalents, so a Hindi
 *  question can retrieve passages from an English document. */
const HINDI_SYNONYMS: Record<string, string[]> = {
  "प्रकाश": ["light"],
  "परावर्तन": ["reflection"],
  "अपवर्तन": ["refraction"],
  "ऊर्जा": ["energy"],
  "बल": ["force"],
  "गति": ["motion"],
  "वेग": ["velocity"],
  "त्वरण": ["acceleration"],
  "द्रव्यमान": ["mass"],
  "तापमान": ["temperature"],
  "ऊष्मा": ["heat"],
  "विद्युत": ["electric", "electricity"],
  "चुंबक": ["magnet"],
  "चुंबकीय": ["magnetic"],
  "धारा": ["current"],
  "कोशिका": ["cell"],
  "पौधा": ["plant"],
  "पौधे": ["plant", "plants"],
  "पत्ती": ["leaf"],
  "जल": ["water"],
  "पानी": ["water"],
  "वायु": ["air"],
  "सूर्य": ["sun", "sunlight"],
  "भोजन": ["food"],
  "श्वसन": ["respiration"],
  "पाचन": ["digestion"],
  "रक्त": ["blood"],
  "हृदय": ["heart"],
  "मस्तिष्क": ["brain"],
  "गुरुत्व": ["gravity"],
  "घर्षण": ["friction"],
  "दाब": ["pressure"],
  "आयतन": ["volume"],
  "घनत्व": ["density"],
  "अम्ल": ["acid"],
  "क्षार": ["base", "alkali"],
  "लवण": ["salt"],
  "धातु": ["metal"],
  "अधातु": ["nonmetal"],
  "तत्व": ["element"],
  "यौगिक": ["compound"],
  "मिश्रण": ["mixture"],
  "विलयन": ["solution"],
  "अभिक्रिया": ["reaction"],
  "प्रकाशसंश्लेषण": ["photosynthesis"],
  "संश्लेषण": ["synthesis"],
  "छाया": ["shadow"],
  "दर्पण": ["mirror"],
  "लेंस": ["lens"],
  "कोण": ["angle"],
  "किरण": ["ray"],
  "तरंग": ["wave"],
  "ध्वनि": ["sound"],
  "आवृत्ति": ["frequency"],
  "वाष्पीकरण": ["evaporation"],
  "संघनन": ["condensation"],
  "वर्षा": ["rain", "precipitation"],
  "मृदा": ["soil"],
  "मिट्टी": ["soil"],
};

export function tokenize(text: string): string[] {
  const raw = (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(
    (t) => t.length > 1 && !STOPWORDS.has(t),
  );
  const expanded: string[] = [];
  for (const t of raw) {
    expanded.push(t);
    const syn = HINDI_SYNONYMS[t];
    if (syn) expanded.push(...syn);
  }
  return expanded;
}

export function wordCount(text: string): number {
  return (text.match(/\S+/g) ?? []).length;
}

/**
 * Reflow PDF line breaks: join wrapped lines, but keep short heading
 * lines separate so "Reflection of Light" does not merge into the
 * first sentence of the paragraph.
 */
export function reflowLines(text: string): string {
  const lines = text.split(/\n/).map((l) => l.trim());
  const out: string[] = [];
  for (const line of lines) {
    if (!line) {
      out.push("");
      continue;
    }
    const prev = out[out.length - 1];
    const prevIsHeading =
      prev !== undefined &&
      prev.length > 0 &&
      prev.length < 60 &&
      !/[.!?।:;]$/.test(prev) &&
      /^[A-Z\u0900-\u097F]/.test(line);
    if (prev && !prevIsHeading && !/[.!?।]$/.test(prev)) {
      out[out.length - 1] = `${prev} ${line}`;
    } else if (prev && !prevIsHeading && prev.length > 60) {
      out[out.length - 1] = `${prev} ${line}`;
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

export function splitSentences(text: string): string[] {
  const segments = reflowLines(text)
    .split(/\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const sentences: string[] = [];
  for (const segment of segments) {
    const parts = segment.match(/[^.!?।]+[.!?।]+["')\]]*|[^.!?।]+$/g) ?? [];
    for (const part of parts) {
      const s = part.trim();
      // Keep real sentences; drop bare headings/fragments.
      if (s.length > 25 && /[.!?।]$/.test(s)) sentences.push(s);
      else if (s.length > 60) sentences.push(s);
    }
  }
  return sentences;
}

/* ------------------------------------------------------------------ */
/* Chunking                                                            */
/* ------------------------------------------------------------------ */

const CHUNK_TARGET = 900; // characters
const CHUNK_OVERLAP = 140;

export function chunkPages(docId: string, pages: DocPage[]): Chunk[] {
  const chunks: Chunk[] = [];
  let index = 0;
  for (const { page, text } of pages) {
    const paragraphs = reflowLines(text)
      .split(/\n+/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    let buffer = "";
    const flush = () => {
      const t = buffer.trim();
      if (t.length > 40) {
        chunks.push({ id: `${docId}-c${index}`, docId, page, index, text: t });
        index += 1;
      }
      buffer = "";
    };
    for (const para of paragraphs) {
      if (para.length > CHUNK_TARGET * 1.6) {
        // Very long paragraph: split by sentences.
        if (buffer) flush();
        let piece = "";
        for (const sentence of splitSentences(para)) {
          if (piece.length + sentence.length > CHUNK_TARGET && piece) {
            buffer = piece;
            flush();
            piece = sentence;
          } else {
            piece = piece ? `${piece} ${sentence}` : sentence;
          }
        }
        buffer = piece;
        continue;
      }
      if (buffer.length + para.length > CHUNK_TARGET && buffer) {
        const tail = buffer.slice(-CHUNK_OVERLAP);
        flush();
        buffer = `${tail} ${para}`;
      } else {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      }
    }
    flush();
  }
  return chunks;
}

export function buildDoc(
  id: string,
  name: string,
  kind: StudyDoc["kind"],
  pages: DocPage[],
): StudyDoc {
  const cleanPages = pages
    .map((p) => ({ page: p.page, text: p.text.replace(/\r\n/g, "\n").trim() }))
    .filter((p) => p.text.length > 0);
  const chunks = chunkPages(id, cleanPages);
  const words = cleanPages.reduce((sum, p) => sum + wordCount(p.text), 0);
  return { id, name, kind, pages: cleanPages, chunks, words, createdAt: Date.now() };
}

/* ------------------------------------------------------------------ */
/* BM25 retrieval                                                      */
/* ------------------------------------------------------------------ */

export interface ScoredChunk {
  chunk: Chunk;
  docName: string;
  score: number; // normalised 0..1-ish relevance
  raw: number;
}

export function retrieve(
  docs: StudyDoc[],
  query: string,
  topK = 5,
): ScoredChunk[] {
  const queryTerms = [...new Set(tokenize(query))];
  if (queryTerms.length === 0) return [];
  const all: { chunk: Chunk; docName: string; tokens: string[] }[] = [];
  for (const doc of docs) {
    for (const chunk of doc.chunks) {
      all.push({ chunk, docName: doc.name, tokens: tokenize(chunk.text) });
    }
  }
  if (all.length === 0) return [];
  const avgLen = all.reduce((s, c) => s + c.tokens.length, 0) / all.length;
  const df = new Map<string, number>();
  for (const term of queryTerms) {
    df.set(term, all.filter((c) => c.tokens.includes(term)).length);
  }
  const k1 = 1.5;
  const b = 0.75;
  const scored = all.map(({ chunk, docName, tokens }) => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    let raw = 0;
    let matched = 0;
    for (const term of queryTerms) {
      const f = tf.get(term) ?? 0;
      if (f === 0) continue;
      matched += 1;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (all.length - n + 0.5) / (n + 0.5));
      raw +=
        idf *
        ((f * (k1 + 1)) /
          (f + k1 * (1 - b + (b * tokens.length) / Math.max(avgLen, 1))));
    }
    // Coverage bonus: matching more distinct query terms matters most.
    const coverage = matched / queryTerms.length;
    const score = coverage * 0.7 + Math.min(raw / 6, 1) * 0.3;
    return { chunk, docName, raw, score: matched === 0 ? 0 : score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, topK);
}

export function toSources(scored: ScoredChunk[]): Source[] {
  return scored.map((s) => ({
    chunkId: s.chunk.id,
    docId: s.chunk.docId,
    docName: s.docName,
    page: s.chunk.page,
    score: Math.round(s.score * 100) / 100,
    text: s.chunk.text,
  }));
}

/* ------------------------------------------------------------------ */
/* Extractive answer composition                                       */
/* ------------------------------------------------------------------ */

const NOT_FOUND: Record<"en" | "hi", string> = {
  en: "I could not find this in your document. The uploaded material does not seem to contain an answer to that question — try rephrasing it with words from the document, or upload the chapter that covers it.",
  hi: "मुझे यह जानकारी आपके दस्तावेज़ में नहीं मिली। अपलोड की गई सामग्री में इस प्रश्न का उत्तर नहीं लगता — दस्तावेज़ के शब्दों का उपयोग करके प्रश्न दोबारा पूछें, या वह अध्याय अपलोड करें जिसमें यह विषय हो।",
};

export function detectLanguage(text: string, pref: Language): "en" | "hi" {
  if (pref === "hi") return "hi";
  if (pref === "en") return "en";
  return /[\u0900-\u097F]/.test(text) ? "hi" : "en";
}

export function extractiveAnswer(
  question: string,
  scored: ScoredChunk[],
  pref: Language,
): { text: string; found: boolean } {
  const lang = detectLanguage(question, pref);
  const best = scored[0];
  if (!best || best.score < 0.18) {
    return { text: NOT_FOUND[lang], found: false };
  }
  const queryTerms = new Set(tokenize(question));
  const candidates: { sentence: string; page: number; score: number }[] = [];
  for (const s of scored.slice(0, 4)) {
    for (const sentence of splitSentences(s.chunk.text)) {
      const clean = sentence.trim();
      // Skip questions, tiny fragments and broken line pieces — they make
      // poor answers even when they contain the query words.
      if (clean.length < 30 || clean.endsWith("?")) continue;
      if (/^[\u093E-\u094D\u0901-\u0903]/.test(clean)) continue;
      // Chunk-boundary fragments often start mid-sentence with a stray
      // Hindi connector ("ए जिनमें...", "हैं: विद्युत...").
      if (/^(ए|हैं|है|और|तो|भी|का|की|के|में|से|पर|जो|कि)[:\s]/.test(clean)) continue;
      const terms = tokenize(clean);
      const hits = terms.filter((t) => queryTerms.has(t)).length;
      if (hits === 0) continue;
      // Definition-like sentences ("X is ...", "X कहलाता है") answer
      // "what is" questions best, so they get a small boost.
      const definitionBoost =
        /\b(is|are|means|refers to)\b/.test(clean) ||
        /(है|हैं|कहलाता|कहते|अर्थ है)/.test(clean)
          ? 0.35
          : 0;
      candidates.push({
        sentence: clean,
        page: s.chunk.page,
        score:
          hits / Math.sqrt(Math.max(terms.length, 1)) + s.score + definitionBoost,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked: typeof candidates = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = c.sentence.slice(0, 60).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(c);
    if (picked.length >= 4) break;
  }
  if (picked.length === 0) return { text: NOT_FOUND[lang], found: false };
  const intro =
    lang === "hi"
      ? "दस्तावेज़ के अनुसार:\n\n"
      : "According to your document:\n\n";
  const body = picked
    .map((p) => `${p.sentence} [p. ${p.page}]`)
    .join("\n\n");
  return { text: intro + body, found: true };
}

/* ------------------------------------------------------------------ */
/* Key terms, definitions, summary, flashcards, quiz                   */
/* ------------------------------------------------------------------ */

export interface Definition {
  term: string;
  definition: string;
  page: number;
}

const DEFINITION_PATTERNS: RegExp[] = [
  /^([A-Z][A-Za-z0-9\- ]{2,48}?)\s+(?:is|are|refers to|means)\s+(.+)$/,
  /^([A-Z][A-Za-z0-9\- ]{2,48}?)\s*[:\-–]\s+(.+)$/,
];

export function extractDefinitions(doc: StudyDoc): Definition[] {
  const defs: Definition[] = [];
  const seen = new Set<string>();
  for (const chunk of doc.chunks) {
    for (const sentence of splitSentences(chunk.text)) {
      for (const pattern of DEFINITION_PATTERNS) {
        const m = sentence.match(pattern);
        if (!m) continue;
        const rawTerm = m[1].trim().replace(/^(the|a|an)\s+/i, "");
        const term = rawTerm.charAt(0).toUpperCase() + rawTerm.slice(1);
        const definition = m[2].trim();
        if (
          term.split(/\s+/).length > 4 ||
          definition.length < 25 ||
          /\d/.test(term) ||
          /^(chapter|unit|lesson|section|part|figure|table|example|note)\b/i.test(term) ||
          /^(it|this|that|there|they|he|she|we|you)$/i.test(term)
        ) {
          continue;
        }
        const key = term.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        defs.push({ term, definition, page: chunk.page });
        break;
      }
    }
  }
  return defs;
}

export function keyTerms(doc: StudyDoc, limit = 24): string[] {
  const freq = new Map<string, number>();
  for (const chunk of doc.chunks) {
    for (const t of tokenize(chunk.text)) {
      if (t.length < 4) continue;
      freq.set(t, (freq.get(t) ?? 0) + 1);
    }
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([t]) => t);
}

export function extractiveSummary(
  doc: StudyDoc,
  maxPoints = 8,
): { text: string; page: number }[] {
  const terms = new Set(keyTerms(doc, 40));
  const sentences: { text: string; page: number; score: number; order: number }[] =
    [];
  let order = 0;
  for (const chunk of doc.chunks) {
    for (const sentence of splitSentences(chunk.text)) {
      const toks = tokenize(sentence);
      if (toks.length < 6 || toks.length > 45) continue;
      const hits = toks.filter((t) => terms.has(t)).length;
      sentences.push({
        text: sentence,
        page: chunk.page,
        score: hits / Math.sqrt(toks.length),
        order: order++,
      });
    }
  }
  const top = [...sentences]
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPoints)
    .sort((a, b) => a.order - b.order);
  const seen = new Set<string>();
  return top
    .filter((s) => {
      const k = s.text.slice(0, 50).toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((s) => ({ text: s.text, page: s.page }));
}

export function makeFlashcards(doc: StudyDoc, limit = 20): Flashcard[] {
  const defs = extractDefinitions(doc);
  const cards: Flashcard[] = defs.slice(0, limit).map((d, i) => ({
    id: `fc-${i}`,
    front: `What is ${d.term}?`,
    back: `${d.term} ${/^(is|are)\b/i.test(d.definition) ? "" : "— "}${d.definition}`,
    page: d.page,
  }));
  if (cards.length < 6) {
    const terms = keyTerms(doc, 30);
    for (const term of terms) {
      if (cards.length >= Math.min(limit, 12)) break;
      const hit = doc.chunks.find((c) =>
        c.text.toLowerCase().includes(term),
      );
      if (!hit) continue;
      const sentence = splitSentences(hit.text).find((s) =>
        s.toLowerCase().includes(term),
      );
      if (!sentence) continue;
      const label = term.charAt(0).toUpperCase() + term.slice(1);
      if (cards.some((c) => c.front.includes(label))) continue;
      cards.push({
        id: `fc-t${cards.length}`,
        front: `What does the document say about ${label}?`,
        back: sentence,
        page: hit.page,
      });
    }
  }
  return cards;
}

function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed || 1;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeQuiz(doc: StudyDoc, limit = 10): QuizQuestion[] {
  const defs = extractDefinitions(doc);
  const questions: QuizQuestion[] = [];
  const seedBase = doc.name.length * 7919 + doc.words;
  defs.slice(0, limit).forEach((d, i) => {
    const distractors = shuffle(
      defs.filter((o) => o.term !== d.term).map((o) => o.term),
      seedBase + i * 31,
    ).slice(0, 3);
    if (distractors.length < 3) return;
    const options = shuffle([d.term, ...distractors], seedBase + i * 57);
    const blanked = d.definition.length > 160
      ? `${d.definition.slice(0, 160)}…`
      : d.definition;
    questions.push({
      id: `q-${i}`,
      question: `Which term is described here? “${blanked}”`,
      options,
      answerIndex: options.indexOf(d.term),
      explanation: `${d.term}: ${d.definition} [p. ${d.page}]`,
      page: d.page,
    });
  });
  if (questions.length < 5) {
    // Cloze fallback from key-term sentences.
    const terms = keyTerms(doc, 40);
    for (const term of terms) {
      if (questions.length >= Math.min(limit, 8)) break;
      const hit = doc.chunks.find((c) =>
        new RegExp(`\\b${term}\\b`, "i").test(c.text),
      );
      if (!hit) continue;
      const sentence = splitSentences(hit.text).find((s) =>
        new RegExp(`\\b${term}\\b`, "i").test(s),
      );
      if (!sentence || sentence.length < 50) continue;
      const label = term.charAt(0).toUpperCase() + term.slice(1);
      if (questions.some((q) => q.options.includes(label))) continue;
      const distractors = shuffle(
        terms.filter((t) => t !== term),
        seedBase + questions.length * 13,
      )
        .slice(0, 3)
        .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
      if (distractors.length < 3) continue;
      const options = shuffle([label, ...distractors], seedBase + questions.length * 17);
      questions.push({
        id: `q-c${questions.length}`,
        question: `Fill in the blank: “${sentence.replace(new RegExp(`\\b${term}\\b`, "i"), "_____")}”`,
        options,
        answerIndex: options.indexOf(label),
        explanation: `${sentence} [p. ${hit.page}]`,
        page: hit.page,
      });
    }
  }
  return questions;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export interface SearchHit {
  chunk: Chunk;
  docName: string;
  count: number;
}

export function searchDocs(docs: StudyDoc[], query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  for (const doc of docs) {
    for (const chunk of doc.chunks) {
      const hay = chunk.text.toLowerCase();
      let count = 0;
      let at = hay.indexOf(q);
      while (at !== -1) {
        count += 1;
        at = hay.indexOf(q, at + q.length);
      }
      if (count > 0) hits.push({ chunk, docName: doc.name, count });
    }
  }
  return hits.sort((a, b) => b.count - a.count).slice(0, 40);
}
