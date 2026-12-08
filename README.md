# StudyDoc AI — Padho, poochho, samjho

Upload your study material (PDF, TXT or Markdown), ask questions in
**English or Hindi**, and get answers grounded only in your document —
every fact cites the exact page it came from, and tapping a citation
shows the source passage. The same chapter instantly becomes a
**summary, flashcards and an MCQ quiz**.

Built as a portfolio project by **Sushil Kumar**.

## Features

- **Upload** PDF (server-side text extraction with real page numbers),
  TXT and MD — drag & drop or file picker. Clear errors for unsupported,
  empty or scanned-image PDFs.
- **Sample chapter** built in (photosynthesis & magnetism notes) so the
  demo works in one click, no file needed.
- **Document library** sidebar with pages / chunks / words stats,
  multi-document search (tick documents to search them together),
  delete, and persistence in `localStorage`.
- **Cited Q&A**: BM25 retrieval over chunks, answers with `[p. N]`
  citations, source panel with the exact passage and relevance score.
  If the document does not contain the answer, it says so instead of
  guessing.
- **Language toggle**: Auto / English / हिंदी (Devanagari). A Hindi
  question can retrieve from an English document via a built-in
  Hindi→English study-term map (प्रकाश → light, परावर्तन → reflection…).
- **Two answer modes**:
  - *Extractive mode* (default, no key): answers are composed from the
    top retrieved sentences of your document. Clearly labelled.
  - *AI mode* (optional Gemini key): Gemini writes the answer from the
    retrieved passages only, instructed to cite pages and refuse when
    the document lacks the answer. If Gemini fails, it falls back to
    extractive instead of dead-ending.
- **Study tools**: key-point summary, flip flashcards (shuffle,
  known / still-learning tracking with progress), and MCQ quiz
  (answer, check, score, explanations with page refs). All work in
  both modes — Gemini-generated with a key, algorithmic without.
- **Search** inside documents with highlighted matches and jump to the
  passage.
- **Copy answer**, **export chat/notes as Markdown**, clear chat.
- **Settings**: paste your own Gemini key (stored only in your
  browser), model name, mode indicator.
- Warm editorial UI with dark mode, responsive mobile layout,
  Enter to send / Shift+Enter for newline.

## Architecture

```
Upload (PDF/TXT/MD)
  -> POST /api/ingest     server-side extraction (MuPDF — correct Hindi/Devanagari text), page numbers kept
  -> chunking             ~900-char chunks with overlap, per page
  -> BM25 retrieval       TF-IDF/BM25-style scoring + query-term coverage,
                          Hindi synonym expansion, relevance scores
  -> POST /api/chat       Gemini grounded generation (if key) with
                          citation instructions, else extractive answer
  -> POST /api/study      summary / flashcards / quiz, Gemini JSON
                          generation with validated fallback
```

Documents and chats live in the browser (`localStorage`); the server is
stateless. The only server calls are ingest (file parsing) and the
optional Gemini requests.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 — click **Try the sample chapter** to see it
work immediately.

Production build:

```bash
npm run build
npm run start
```

## Gemini key (optional)

The app works fully without a key. For AI-written answers:

1. Get a free key at https://aistudio.google.com/apikey
2. Either paste it in the app under **Settings** (stored only in your
   browser), or set it on the server:

```bash
cp .env.example .env.local
# then edit .env.local
GEMINI_API_KEY=your-key-here
GEMINI_MODEL=gemini-2.5-flash   # optional override
```

## Deploy on Vercel

1. Push this folder to a GitHub repo.
2. Import the repo at https://vercel.com/new (framework preset:
   Next.js, no settings to change).
3. Optionally add `GEMINI_API_KEY` in Project Settings →
   Environment Variables (or let each user paste their own key in
   Settings).
4. Deploy.

## Honest limitations

- **Extractive fallback is quotation, not understanding.** Without a
  Gemini key, answers are the most relevant sentences from your
  document, and flashcards/quiz are generated from definition patterns
  and key terms. Good for revision, not a tutor.
- **Scanned PDFs need OCR**, which is not implemented — they are
  detected and rejected with a clear message.
- **Retrieval is BM25, not embeddings.** There is no vector database
  yet. Roadmap: sentence-transformer embeddings + Qdrant/Chroma for
  semantic retrieval, and RAGAS-style evaluation of answer faithfulness.
  (Not claimed as implemented — they are the next step.)
- Documents are stored in `localStorage` (~5 MB browser limit), so
  very large libraries will need deletion of old documents. No accounts
  or cloud sync.
- Quiz/flashcard quality depends on how definition-rich the chapter is.

## Skills demonstrated

Next.js App Router + TypeScript (strict), Tailwind CSS design system,
REST API routes, server-side PDF parsing, text chunking, BM25
information retrieval, prompt engineering for grounded generation with
citations, structured JSON generation with validation and fallbacks,
Hindi/English cross-lingual retrieval, state persistence, responsive
and dark-mode UI.

---

Created with ❤ by Sushil
