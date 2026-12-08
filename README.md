# StudyDoc AI

**Live:** https://studydoc-ai.vercel.app

I made this because revising from long PDFs is painful. You upload a
chapter, ask questions in English or Hindi, and every answer points to
the page it came from — so you can check it yourself instead of trusting
the app blindly. The same chapter can also become a summary, flashcards
and a small MCQ quiz for revision.

No file handy? There is a sample chapter built in, just open the site
and click it.

## What it does

- Upload PDF, TXT or Markdown files (drag and drop works). Hindi PDFs
  work properly — that took some effort, most PDF parsers break Hindi
  matras. This one uses MuPDF, which doesn't.
- Ask questions and get answers with page citations. Tap a citation to
  see the exact passage. If the answer is not in your document, it says
  so instead of making something up.
- Hindi questions work even on English documents for common study terms
  (प्रकाश → light, परावर्तन → reflection, and so on).
- Summary, flashcards (with "I know this / still learning" tracking)
  and a quiz with score and explanations, all from your own chapter.
- Search inside the document, copy an answer, or export your Q&A as a
  Markdown file.
- Dark mode, and it works fine on mobile.

Your documents and chats stay in your own browser. Nothing is stored on
a server.

## Two modes

By default it runs without any API key. In that mode answers are picked
from the most relevant lines of your document — honest quoting, not
real understanding. The app labels this clearly.

If you add a free Gemini key in Settings, Gemini writes the answers
from the same retrieved passages and generates better flashcards and
quiz questions. The key is stored only in your browser. If Gemini
fails for some reason, it falls back to the default mode instead of
showing an error page.

## Running it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

To use a server-side Gemini key instead of the Settings one, copy
`.env.example` to `.env.local` and fill in `GEMINI_API_KEY`.

## How it works, briefly

The server extracts text page by page (MuPDF) and streams progress back
while it reads, which is what the upload progress bar shows. In the
browser the text is split into chunks, and questions are matched
against those chunks with BM25 scoring. The top passages go to
`/api/chat`, which either quotes them or asks Gemini to answer from
them with citations. Summary, flashcards and quiz come from
`/api/study`, with a built-in fallback when there is no Gemini key.

Built with Next.js, TypeScript and Tailwind CSS.

## Known limitations

- Scanned PDFs (photos of pages) don't work yet — they need OCR. The
  app detects them and tells you instead of failing silently.
- Search is keyword-based (BM25), not semantic. Embeddings with a
  vector store are the next thing I want to try.
- Documents live in `localStorage`, so there is a browser storage
  limit and no sync between devices.
- Flashcard and quiz quality depends on the chapter. Definition-heavy
  notes work best.

---

Created with ❤ by Sushil
