import { NextResponse } from "next/server";
import * as mupdf from "mupdf";
import type { DocPage } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Clean extracted text: NFC-normalise (so Hindi matras combine properly),
 * drop control characters that some PDF fonts emit, and tidy whitespace.
 */
function cleanText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split plain text into pseudo-pages so citations still make sense. */
function paginateText(text: string): DocPage[] {
  const explicit = text.split(/\f/); // form-feed page breaks
  if (explicit.length > 1) {
    return explicit.map((t, i) => ({ page: i + 1, text: cleanText(t) }));
  }
  const paragraphs = text.split(/\n{2,}/);
  const pages: DocPage[] = [];
  let buffer = "";
  for (const para of paragraphs) {
    if (buffer.length + para.length > 3200 && buffer) {
      pages.push({ page: pages.length + 1, text: cleanText(buffer) });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) pages.push({ page: pages.length + 1, text: cleanText(buffer) });
  return pages;
}

type StreamEvent =
  | { type: "progress"; page: number; totalPages: number }
  | { type: "done"; name: string; kind: string; totalPages: number; pages: DocPage[] }
  | { type: "error"; error: string };

/**
 * Streams newline-delimited JSON so the client can show real progress:
 * one "progress" event per extracted page, then a final "done" event
 * with the full text (or an "error" event).
 */
function streamResult(produce: (send: (e: StreamEvent) => void) => void) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (e: StreamEvent) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        produce(send);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        send({ type: "error", error: `Could not read that file: ${message}` });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Expected a multipart form upload with a 'file' field.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("No file was uploaded.");
  if (file.size === 0) return fail("That file is empty.");
  if (file.size > MAX_BYTES) {
    return fail("File is larger than 15 MB. Please upload a smaller file.", 413);
  }

  const name = file.name || "Untitled";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!["pdf", "txt", "md", "markdown"].includes(ext)) {
    return fail(
      `Unsupported file type ".${ext || "?"}". StudyDoc AI accepts PDF, TXT and MD files.`,
      415,
    );
  }
  const buffer = new Uint8Array(await file.arrayBuffer());

  return streamResult((send) => {
    if (ext === "pdf") {
      // MuPDF extracts Devanagari (Hindi) text correctly, unlike pdf.js,
      // which garbles matras and conjuncts in most Hindi PDFs.
      const doc = mupdf.Document.openDocument(buffer, "application/pdf");
      const totalPages = doc.countPages();
      const pages: DocPage[] = [];
      for (let i = 0; i < totalPages; i++) {
        const page = doc.loadPage(i);
        const text = cleanText(page.toStructuredText("preserve-whitespace").asText());
        pages.push({ page: i + 1, text });
        send({ type: "progress", page: i + 1, totalPages });
      }
      const totalChars = pages.reduce((s, p) => s + p.text.trim().length, 0);
      if (totalChars < 40) {
        send({
          type: "error",
          error:
            "No readable text found in this PDF. It is probably a scanned image — scanned PDFs need OCR, which StudyDoc AI does not do yet. Try a text-based PDF, TXT or MD file.",
        });
        return;
      }
      send({ type: "done", name, kind: "pdf", totalPages, pages });
      return;
    }

    const text = new TextDecoder("utf-8").decode(buffer);
    if (text.trim().length < 40) {
      send({
        type: "error",
        error:
          "That file has almost no text. Upload a document with at least a few sentences.",
      });
      return;
    }
    const pages = paginateText(text);
    send({ type: "progress", page: pages.length, totalPages: pages.length });
    send({
      type: "done",
      name,
      kind: ext === "txt" ? "txt" : "md",
      totalPages: pages.length,
      pages,
    });
  });
}
