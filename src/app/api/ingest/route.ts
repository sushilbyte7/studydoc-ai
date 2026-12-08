import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import type { DocPage } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Split plain text into pseudo-pages so citations still make sense. */
function paginateText(text: string): DocPage[] {
  const explicit = text.split(/\f/); // form-feed page breaks
  if (explicit.length > 1) {
    return explicit.map((t, i) => ({ page: i + 1, text: t }));
  }
  const paragraphs = text.split(/\n{2,}/);
  const pages: DocPage[] = [];
  let buffer = "";
  for (const para of paragraphs) {
    if (buffer.length + para.length > 3200 && buffer) {
      pages.push({ page: pages.length + 1, text: buffer });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) pages.push({ page: pages.length + 1, text: buffer });
  return pages;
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
  const buffer = new Uint8Array(await file.arrayBuffer());

  try {
    if (ext === "pdf") {
      const pdf = await getDocumentProxy(buffer);
      const { totalPages, text } = await extractText(pdf, {
        mergePages: false,
      });
      const pageTexts = Array.isArray(text) ? text : [text];
      const pages: DocPage[] = pageTexts.map((t, i) => ({
        page: i + 1,
        text: t ?? "",
      }));
      const totalChars = pages.reduce((s, p) => s + p.text.trim().length, 0);
      if (totalChars < 40) {
        return fail(
          "No readable text found in this PDF. It is probably a scanned image — scanned PDFs need OCR, which StudyDoc AI does not do yet. Try a text-based PDF, TXT or MD file.",
          422,
        );
      }
      return NextResponse.json({
        name,
        kind: "pdf",
        totalPages,
        pages,
      });
    }

    if (ext === "txt" || ext === "md" || ext === "markdown") {
      const text = new TextDecoder("utf-8").decode(buffer);
      if (text.trim().length < 40) {
        return fail(
          "That file has almost no text. Upload a document with at least a few sentences.",
          422,
        );
      }
      const pages = paginateText(text);
      return NextResponse.json({
        name,
        kind: ext === "txt" ? "txt" : "md",
        totalPages: pages.length,
        pages,
      });
    }

    return fail(
      `Unsupported file type ".${ext || "?"}". StudyDoc AI accepts PDF, TXT and MD files.`,
      415,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return fail(`Could not read that file: ${message}`, 422);
  }
}
