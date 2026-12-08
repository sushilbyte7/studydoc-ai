"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import StudyTools from "@/components/StudyTools";
import {
  BookIcon,
  CardsIcon,
  ChatIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileIcon,
  MenuIcon,
  MoonIcon,
  QuizIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  SparkIcon,
  SummaryIcon,
  SunIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from "@/components/icons";
import { SAMPLE_NAME, SAMPLE_PAGES } from "@/lib/sample";
import {
  buildDoc,
  extractDefinitions,
  retrieve,
  searchDocs,
  toSources,
} from "@/lib/text";
import type {
  AnswerMode,
  ChatMessage,
  Language,
  Source,
  StudyDoc,
} from "@/lib/types";

type Tab = "chat" | "summary" | "flashcards" | "quiz" | "search";

type UploadProgress = {
  name: string;
  phase: "uploading" | "reading" | "done";
  percent: number;
  page?: number;
  totalPages?: number;
  etaSeconds?: number;
  fileIndex: number;
  fileCount: number;
};

type IngestEvent =
  | { type: "progress"; page: number; totalPages: number }
  | {
      type: "done";
      name: string;
      kind: StudyDoc["kind"];
      totalPages: number;
      pages: StudyDoc["pages"];
    }
  | { type: "error"; error: string };

const LS_DOCS = "studydoc.docs.v1";
const LS_CHATS = "studydoc.chats.v1";
const LS_KEY = "studydoc.geminiKey";
const LS_DARK = "studydoc.dark";
const LS_LANG = "studydoc.lang";

const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

/** "Light_hin.pdf" reads better as "Light hin" in headings. */
const prettyName = (name: string) =>
  name.replace(/\.(pdf|txt|md|markdown)$/i, "").replace(/[_-]+/g, " ").trim() || name;

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "chat", label: "Ask", icon: <ChatIcon className="h-4 w-4" /> },
  { id: "summary", label: "Summary", icon: <SummaryIcon className="h-4 w-4" /> },
  { id: "flashcards", label: "Flashcards", icon: <CardsIcon className="h-4 w-4" /> },
  { id: "quiz", label: "Quiz", icon: <QuizIcon className="h-4 w-4" /> },
  { id: "search", label: "Search", icon: <SearchIcon className="h-4 w-4" /> },
];

export default function Home() {
  const [docs, setDocs] = useState<StudyDoc[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});
  const [tab, setTab] = useState<Tab>("chat");
  const [language, setLanguage] = useState<Language>("auto");
  const [apiKey, setApiKey] = useState("");
  const [dark, setDark] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const activeDoc = docs.find((d) => d.id === activeId) ?? null;
  const chatDocs = useMemo(
    () => docs.filter((d) => checkedIds.includes(d.id)),
    [docs, checkedIds],
  );
  const messages = activeId ? (chats[activeId] ?? []) : [];
  const mode: AnswerMode = apiKey ? "ai" : "extractive";

  /* ---------------- persistence ---------------- */
  useEffect(() => {
    try {
      const savedDocs = JSON.parse(localStorage.getItem(LS_DOCS) ?? "[]") as StudyDoc[];
      const savedChats = JSON.parse(localStorage.getItem(LS_CHATS) ?? "{}") as Record<
        string,
        ChatMessage[]
      >;
      setDocs(savedDocs);
      setChats(savedChats);
      if (savedDocs.length > 0) {
        setActiveId(savedDocs[0].id);
        setCheckedIds([savedDocs[0].id]);
      }
      setApiKey(localStorage.getItem(LS_KEY) ?? "");
      const savedLang = localStorage.getItem(LS_LANG) as Language | null;
      if (savedLang) setLanguage(savedLang);
      const savedDark = localStorage.getItem(LS_DARK);
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      setDark(savedDark ? savedDark === "1" : prefersDark);
    } catch {
      /* corrupted storage: start fresh */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(LS_DOCS, JSON.stringify(docs));
    } catch {
      showToast("Storage is full — delete an old document to save new ones.");
    }
  }, [docs, hydrated]);

  useEffect(() => {
    if (hydrated) localStorage.setItem(LS_CHATS, JSON.stringify(chats));
  }, [chats, hydrated]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (hydrated) localStorage.setItem(LS_DARK, dark ? "1" : "0");
  }, [dark, hydrated]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending, tab]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  /* ---------------- documents ---------------- */
  const addDoc = useCallback((doc: StudyDoc) => {
    setDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
    setActiveId(doc.id);
    setCheckedIds((prev) => [...new Set([doc.id, ...prev])]);
    setTab("chat");
    setSidebarOpen(false);
  }, []);

  const addSample = useCallback(() => {
    const existing = docs.find((d) => d.kind === "sample");
    if (existing) {
      setActiveId(existing.id);
      setCheckedIds((prev) => [...new Set([existing.id, ...prev])]);
      setTab("chat");
      setSidebarOpen(false);
      return;
    }
    addDoc(buildDoc(uid(), SAMPLE_NAME, "sample", SAMPLE_PAGES));
    showToast("Sample notes added. Ask a question below.");
  }, [docs, addDoc, showToast]);

  /**
   * Upload one file with real progress: XHR reports upload bytes, then the
   * server streams one event per extracted page, so the bar shows how much
   * is done and roughly how long is left.
   */
  const uploadOne = useCallback(
    (file: File, fileIndex: number, fileCount: number) =>
      new Promise<Extract<IngestEvent, { type: "done" }>>((resolve, reject) => {
        const startedAt = Date.now();
        const etaFor = (percent: number) => {
          if (percent <= 2 || percent >= 100) return undefined;
          const elapsed = (Date.now() - startedAt) / 1000;
          return Math.max(1, Math.round((elapsed / percent) * (100 - percent)));
        };
        const report = (partial: Partial<UploadProgress>) =>
          setProgress((prev) => {
            const next: UploadProgress = {
              name: file.name,
              phase: "uploading",
              percent: 0,
              fileIndex,
              fileCount,
              ...prev,
              ...partial,
            };
            next.percent = Math.min(100, Math.max(prev?.percent ?? 0, next.percent));
            next.etaSeconds = etaFor(next.percent);
            return next;
          });

        report({ phase: "uploading", percent: 1 });
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/ingest");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            // Uploading is the first half of the bar; reading pages is the rest.
            report({ phase: "uploading", percent: (e.loaded / e.total) * 50 });
          }
        };

        let seen = 0;
        let buffer = "";
        let settled = false;
        const handleLine = (line: string) => {
          if (!line.trim()) return;
          let event: IngestEvent;
          try {
            event = JSON.parse(line) as IngestEvent;
          } catch {
            return;
          }
          if (event.type === "progress") {
            report({
              phase: "reading",
              page: event.page,
              totalPages: event.totalPages,
              percent:
                50 + (event.totalPages ? (event.page / event.totalPages) * 50 : 0),
            });
          } else if (event.type === "done" && !settled) {
            settled = true;
            report({ phase: "done", percent: 100 });
            resolve(event);
          } else if (event.type === "error" && !settled) {
            settled = true;
            reject(new Error(event.error));
          }
        };
        const drain = () => {
          const text = xhr.responseText.slice(seen);
          seen = xhr.responseText.length;
          buffer += text;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          lines.forEach(handleLine);
        };
        xhr.onprogress = drain;
        xhr.onload = () => {
          drain();
          if (buffer.trim()) handleLine(buffer);
          if (!settled) {
            settled = true;
            if (xhr.status >= 400) {
              let message = "Upload failed.";
              try {
                message = JSON.parse(xhr.responseText).error ?? message;
              } catch {
                /* keep default */
              }
              reject(new Error(message));
            } else {
              reject(new Error("Upload finished but no result came back. Please try again."));
            }
          }
        };
        xhr.onerror = () => {
          if (!settled) {
            settled = true;
            reject(new Error("Network error while uploading. Check your connection and try again."));
          }
        };
        const form = new FormData();
        form.append("file", file);
        xhr.send(form);
      }),
    [],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = [...files];
      if (list.length === 0) return;
      setUploading(true);
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        try {
          const data = await uploadOne(file, i + 1, list.length);
          const doc = buildDoc(uid(), data.name, data.kind, data.pages);
          if (doc.chunks.length === 0) {
            throw new Error("No readable text could be extracted from that file.");
          }
          addDoc(doc);
          // No toast here: the progress card already shows 100% / done,
          // and a toast would cover it on mobile.
        } catch (e) {
          showToast(e instanceof Error ? e.message : "Upload failed.");
        }
      }
      // Let the 100% state be seen briefly, then clear the progress card.
      window.setTimeout(() => setProgress(null), 900);
      setUploading(false);
    },
    [addDoc, showToast, uploadOne],
  );

  const deleteDoc = useCallback(
    (id: string) => {
      setDocs((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (activeId === id) setActiveId(next[0]?.id ?? null);
        return next;
      });
      setCheckedIds((prev) => prev.filter((c) => c !== id));
      setChats((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      showToast("Document deleted.");
    },
    [activeId, showToast],
  );

  const toggleChecked = (id: string) =>
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );

  /* ---------------- chat ---------------- */
  const suggestions = useMemo(() => {
    if (!activeDoc) return [];
    const defs = extractDefinitions(activeDoc).slice(0, 3);
    const qs = defs.map((d) => `What is ${d.term}?`);
    qs.push("Summarise this chapter in simple words.");
    return qs.slice(0, 4);
  }, [activeDoc]);

  const sendQuestion = useCallback(
    async (raw?: string) => {
      const question = (raw ?? input).trim();
      if (!question || sending) return;
      if (chatDocs.length === 0) {
        showToast("Select at least one document (tick it in the library) first.");
        return;
      }
      const scopeId = activeId ?? chatDocs[0].id;
      const userMsg: ChatMessage = {
        id: uid(),
        role: "user",
        text: question,
        ts: Date.now(),
      };
      setChats((prev) => ({
        ...prev,
        [scopeId]: [...(prev[scopeId] ?? []), userMsg],
      }));
      setInput("");
      setSending(true);
      try {
        const scored = retrieve(chatDocs, question, 5);
        const seenPages = new Set<string>();
        const sources = toSources(scored).filter((src) => {
          const key = `${src.docId}:${src.page}`;
          if (seenPages.has(key)) return false;
          seenPages.add(key);
          return true;
        });
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { "x-gemini-key": apiKey } : {}),
          },
          body: JSON.stringify({ question, language, sources }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Could not get an answer.");
        const assistantMsg: ChatMessage = {
          id: uid(),
          role: "assistant",
          text: data.answer,
          sources: data.found ? sources : [],
          mode: data.mode,
          ts: Date.now(),
        };
        setChats((prev) => ({
          ...prev,
          [scopeId]: [...(prev[scopeId] ?? []), assistantMsg],
        }));
        if (data.warning) showToast(data.warning);
      } catch (e) {
        const assistantMsg: ChatMessage = {
          id: uid(),
          role: "assistant",
          text: `Sorry, something went wrong: ${e instanceof Error ? e.message : "unknown error"}. Please try again.`,
          ts: Date.now(),
        };
        setChats((prev) => ({
          ...prev,
          [scopeId]: [...(prev[scopeId] ?? []), assistantMsg],
        }));
      } finally {
        setSending(false);
      }
    },
    [input, sending, chatDocs, activeId, apiKey, language, showToast],
  );

  const onInputKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion();
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied to clipboard.");
    } catch {
      showToast("Copy failed — select the text manually.");
    }
  };

  const exportMarkdown = () => {
    if (!activeDoc) return;
    const lines = [
      `# Study notes — ${activeDoc.name}`,
      "",
      `Exported from StudyDoc AI on ${new Date().toLocaleString()}`,
      "",
    ];
    if (messages.length === 0) lines.push("_No questions asked yet._");
    for (const m of messages) {
      lines.push(m.role === "user" ? `## Q: ${m.text}` : m.text, "");
      if (m.sources && m.sources.length > 0) {
        lines.push(
          "Sources: " +
            m.sources
              .map((s) => `${s.docName} p. ${s.page} (${Math.round(s.score * 100)}%)`)
              .join("; "),
          "",
        );
      }
    }
    lines.push("---", "Created with ❤ by Sushil");
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeDoc.name.replace(/[^\w\- ]+/g, "").trim() || "studydoc"}-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Notes downloaded as Markdown.");
  };

  const openCitation = (msg: ChatMessage, page: number) => {
    const match = msg.sources?.find((s) => s.page === page) ?? msg.sources?.[0];
    if (match) setSource(match);
  };

  /* ---------------- render helpers ---------------- */
  const dropHandlers = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: () => setDragOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      void handleFiles(e.dataTransfer.files);
    },
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-hairline p-4">
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex w-full items-center justify-center gap-2 rounded-md2 bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primaryactive disabled:opacity-60"
        >
          <UploadIcon className="h-4 w-4" />
          {uploading ? "Reading file…" : "Upload PDF / TXT / MD"}
        </button>
        <button
          onClick={addSample}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-md2 border border-hairline bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition hover:border-primary hover:text-primary"
        >
          <SparkIcon className="h-4 w-4" />
          Try sample notes
        </button>
        <p className="mt-3 text-center text-xs leading-relaxed text-muted">
          Drag &amp; drop works too. Files stay in your browser.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <p className="px-1 pb-2 font-mono text-[11px] uppercase tracking-[1.5px] text-muted">
          Library {docs.length > 0 && `· ${docs.length}`}
        </p>
        {docs.length === 0 ? (
          <div className="rounded-lg2 border border-dashed border-hairline p-4 text-sm leading-relaxed text-muted">
            No documents yet. Upload a chapter, or start with the sample notes
            to see how it works.
          </div>
        ) : (
          <ul className="space-y-2">
            {docs.map((doc) => {
              const isActive = doc.id === activeId;
              const checked = checkedIds.includes(doc.id);
              return (
                <li
                  key={doc.id}
                  className={`group rounded-lg2 border p-3 transition ${
                    isActive
                      ? "border-primary/60 bg-card shadow-soft"
                      : "border-hairline bg-canvas hover:border-creamstrong hover:bg-surface"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleChecked(doc.id)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#cc785c]"
                      aria-label={`Include ${doc.name} in answers`}
                      title="Include in answers"
                    />
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        setActiveId(doc.id);
                        if (!checked) toggleChecked(doc.id);
                        setSidebarOpen(false);
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium leading-snug text-ink">
                        <FileIcon className="h-4 w-4 shrink-0 text-primary" />
                        <span className="line-clamp-2">{doc.name}</span>
                      </span>
                      <span className="mt-1.5 block whitespace-nowrap font-mono text-[10.5px] text-muted">
                        {doc.pages.length} pages · {doc.chunks.length} chunks ·{" "}
                        {doc.words.toLocaleString()} words
                      </span>
                    </button>
                    <button
                      onClick={() => deleteDoc(doc.id)}
                      className="shrink-0 rounded-md p-2 text-muted transition hover:bg-error/10 hover:text-error focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                      aria-label={`Delete ${doc.name}`}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {docs.length > 1 && (
          <p className="px-1 pt-3 text-xs leading-relaxed text-muted">
            Ticked documents are searched together when you ask a question.
          </p>
        )}
      </div>

      <div className="border-t border-hairline p-4 text-center text-[13px] text-muted">
        Created with <span className="text-primary">❤</span> by Sushil
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col" {...dropHandlers}>
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ---------- header ---------- */}
      <header className="z-30 flex h-16 shrink-0 items-center gap-2 border-b border-hairline bg-canvas/90 px-3 backdrop-blur sm:gap-3 sm:px-6">
        <button
          className="rounded-md p-1.5 text-ink hover:bg-surface lg:hidden"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open library"
        >
          <MenuIcon />
        </button>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg2 bg-primary text-white sm:h-10 sm:w-10">
            <BookIcon />
          </span>
          <div className="leading-tight">
            <p className="whitespace-nowrap font-serif text-[17px] tracking-[-0.3px] text-ink sm:text-[22px]">
              StudyDoc <span className="text-primary">AI</span>
            </p>
            <p className="hidden text-xs text-muted sm:block">
              Padho, poochho, samjho.
            </p>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span
            className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium md:inline-flex ${
              mode === "ai"
                ? "bg-teal/15 text-[#2f7a6a] dark:text-teal"
                : "bg-card text-muted"
            }`}
            title={
              mode === "ai"
                ? "Gemini generates answers from retrieved passages"
                : "Answers are extracted directly from your document"
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${mode === "ai" ? "bg-teal" : "bg-amber"}`}
            />
            {mode === "ai" ? "AI mode · Gemini" : "Extractive mode"}
          </span>

          <div
            className="flex rounded-md2 border border-hairline bg-surface p-0.5 text-[13px] font-medium"
            role="group"
            aria-label="Answer language"
          >
            {(
              [
                ["auto", "Auto", "Auto"],
                ["en", "EN", "English"],
                ["hi", "हिंदी", "हिंदी"],
              ] as [Language, string, string][]
            ).map(([value, short, full]) => (
              <button
                key={value}
                onClick={() => {
                  setLanguage(value);
                  localStorage.setItem(LS_LANG, value);
                }}
                className={`rounded-[6px] px-1.5 py-1.5 text-xs transition sm:px-3 sm:text-[13px] ${
                  language === value
                    ? "bg-card text-ink shadow-soft"
                    : "text-muted hover:text-ink"
                }`}
              >
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{full}</span>
              </button>
            ))}
          </div>

          <button
            onClick={() => setDark((d) => !d)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition hover:border-primary hover:text-primary sm:h-9 sm:w-9"
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <SunIcon className="h-[18px] w-[18px]" /> : <MoonIcon className="h-[18px] w-[18px]" />}
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition hover:border-primary hover:text-primary sm:h-9 sm:w-9"
            aria-label="Settings"
          >
            <SettingsIcon className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      {/* ---------- body ---------- */}
      <div className="relative flex min-h-0 flex-1">
        {/* sidebar desktop */}
        <aside className="hidden w-[300px] shrink-0 border-r border-hairline bg-surface lg:block">
          {sidebar}
        </aside>

        {/* sidebar mobile */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              className="absolute inset-0 bg-black/40"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close library"
            />
            <aside className="absolute inset-y-0 left-0 w-[300px] max-w-[85vw] bg-surface shadow-lift">
              <button
                className="absolute right-3 top-3 rounded-md p-1.5 text-muted hover:text-ink"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close"
              >
                <XIcon />
              </button>
              {sidebar}
            </aside>
          </div>
        )}

        {/* main */}
        <main className="min-w-0 flex-1 overflow-y-auto">
          {!hydrated ? (
            <div className="flex h-full items-center justify-center text-muted">
              Loading your library…
            </div>
          ) : !activeDoc ? (
            <EmptyState
              onUpload={() => fileRef.current?.click()}
              onSample={addSample}
              uploading={uploading}
            />
          ) : (
            <div className="mx-auto w-full max-w-[880px] px-4 pb-10 pt-6 sm:px-6">
              {/* doc heading */}
              <div className="animate-fadeUp">
                <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-muted">
                  {activeDoc.kind === "sample" ? "Sample document" : `${activeDoc.kind.toUpperCase()} document`}
                  {" · "}
                  {activeDoc.pages.length} pages · {activeDoc.chunks.length} chunks ·{" "}
                  {activeDoc.words.toLocaleString()} words
                </p>
                <h1
                  className="mt-2 break-words font-serif text-[28px] leading-[1.15] tracking-[-0.5px] text-ink sm:text-[40px]"
                  title={activeDoc.name}
                >
                  {prettyName(activeDoc.name)}
                </h1>
              </div>

              {/* tabs */}
              <nav
                className="sticky top-0 z-10 -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-hairline bg-canvas/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6"
                aria-label="Study tools"
              >
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-md2 px-3 py-2 text-sm font-medium transition sm:px-3.5 ${
                      tab === t.id
                        ? "bg-card text-ink shadow-soft"
                        : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                ))}
                <div className="ml-auto hidden shrink-0 gap-2 md:flex">
                  <button
                    onClick={exportMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-md2 px-3 py-2 text-sm font-medium text-muted transition hover:bg-surface hover:text-ink"
                  >
                    <DownloadIcon /> Export notes
                  </button>
                  {messages.length > 0 && (
                    <button
                      onClick={() => {
                        setChats((prev) => ({ ...prev, [activeDoc.id]: [] }));
                        showToast("Chat cleared.");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md2 px-3 py-2 text-sm font-medium text-muted transition hover:bg-surface hover:text-error"
                    >
                      <TrashIcon /> Clear chat
                    </button>
                  )}
                </div>
              </nav>

              <div className="pt-6">
                {tab === "chat" && (
                  <ChatPanel
                    messages={messages}
                    sending={sending}
                    input={input}
                    setInput={setInput}
                    onSend={() => void sendQuestion()}
                    onKey={onInputKey}
                    suggestions={suggestions}
                    onSuggest={(q) => void sendQuestion(q)}
                    onCopy={copyText}
                    onCitation={openCitation}
                    onSource={setSource}
                    chatDocCount={chatDocs.length}
                    chatEndRef={chatEndRef}
                  />
                )}
                {(tab === "summary" || tab === "flashcards" || tab === "quiz") && (
                  <StudyTools
                    key={`${activeDoc.id}-${tab}`}
                    kind={tab}
                    doc={activeDoc}
                    apiKey={apiKey}
                  />
                )}
                {tab === "search" && (
                  <SearchPanel
                    docs={chatDocs.length ? chatDocs : [activeDoc]}
                    onSource={setSource}
                  />
                )}
              </div>

              <footer className="mt-14 border-t border-hairline pt-6 text-center text-sm text-muted">
                Answers come only from your documents, with page citations.
                <span className="lg:hidden">
                  {" "}
                  Created with <span className="text-primary">❤</span> by Sushil
                </span>
              </footer>
            </div>
          )}
        </main>

        {/* source panel */}
        {source && (
          <SourcePanel source={source} onClose={() => setSource(null)} />
        )}
      </div>

      {/* drag overlay */}
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/60 p-6">
          <div className="rounded-xl2 border-2 border-dashed border-primary bg-canvas px-10 py-14 text-center shadow-lift">
            <UploadIcon className="mx-auto h-10 w-10 text-primary" />
            <p className="mt-4 font-serif text-2xl text-ink">
              Drop your notes to add them
            </p>
            <p className="mt-1 text-sm text-muted">PDF, TXT or MD</p>
          </div>
        </div>
      )}

      {/* settings */}
      {settingsOpen && (
        <SettingsModal
          apiKey={apiKey}
          onSave={(key) => {
            setApiKey(key);
            if (key) localStorage.setItem(LS_KEY, key);
            else localStorage.removeItem(LS_KEY);
            setSettingsOpen(false);
            showToast(
              key
                ? "Gemini key saved in this browser. AI mode is on."
                : "Key removed. Extractive mode is on.",
            );
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* upload progress */}
      {progress && <UploadProgressCard progress={progress} />}

      {/* toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-fadeUp rounded-lg2 bg-darksurface px-5 py-3.5 text-center text-sm text-[#faf9f5] shadow-lift sm:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function UploadProgressCard({ progress }: { progress: UploadProgress }) {
  const percent = Math.round(progress.percent);
  const label =
    progress.phase === "done"
      ? "Done — opening your document…"
      : progress.phase === "reading"
        ? progress.totalPages
          ? `Reading page ${progress.page ?? 0} of ${progress.totalPages}…`
          : "Reading your file…"
        : "Uploading…";
  return (
    <div
      className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-fadeUp rounded-xl2 border border-hairline bg-canvas p-5 shadow-lift"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Processing ${progress.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{progress.name}</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {label}
            {progress.fileCount > 1 &&
              ` · file ${progress.fileIndex} of ${progress.fileCount}`}
          </p>
        </div>
        <span className="shrink-0 font-serif text-[26px] leading-none text-primary">
          {percent}%
        </span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-card">
        <div
          className="relative h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        >
          <span className="absolute inset-0 animate-pulse bg-white/25" />
        </div>
      </div>
      <p className="mt-2.5 text-[13px] text-muted">
        {progress.phase === "done"
          ? "All pages read."
          : progress.etaSeconds
            ? `About ${progress.etaSeconds} second${progress.etaSeconds === 1 ? "" : "s"} left…`
            : "Estimating time…"}
      </p>
    </div>
  );
}

function EmptyState({
  onUpload,
  onSample,
  uploading,
}: {
  onUpload: () => void;
  onSample: () => void;
  uploading: boolean;
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[880px] flex-col justify-center px-4 py-14 sm:px-6">
      <div className="animate-fadeUp">
        <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-primary">
          Your notes, answered
        </p>
        <h1 className="mt-3 font-serif text-[42px] leading-[1.08] tracking-[-1px] text-ink sm:text-[60px]">
          Padho, poochho,
          <br />
          samjho.
        </h1>
        <p className="mt-5 max-w-[560px] text-[17px] leading-relaxed text-body">
          Upload a chapter — PDF, TXT or Markdown — and ask questions in
          English or Hindi. Every answer cites the exact page it came from.
          Then turn the same chapter into a summary, flashcards and a quiz.
        </p>
      </div>

      <div className="mt-9 grid gap-4 sm:grid-cols-2">
        <button
          onClick={onUpload}
          disabled={uploading}
          className="group rounded-xl2 border-2 border-dashed border-creamstrong bg-surface p-7 text-left shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-primary hover:shadow-lift disabled:opacity-60"
        >
          <UploadIcon className="h-8 w-8 text-primary" />
          <span className="mt-4 block font-serif text-[22px] text-ink">
            {uploading ? "Reading your file…" : "Upload your notes"}
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-muted">
            PDF with page numbers, or plain TXT / MD. Drag &amp; drop anywhere
            on this page.
          </span>
        </button>
        <button
          onClick={onSample}
          className="group rounded-xl2 bg-darksurface p-7 text-left shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-darkelev hover:shadow-lift"
        >
          <SparkIcon className="h-8 w-8 text-amber" />
          <span className="mt-4 block font-serif text-[22px] text-[#faf9f5]">
            Try the sample chapter
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-[#a09d96]">
            Photosynthesis &amp; magnetism notes, ready in one click. No file
            needed.
          </span>
        </button>
      </div>

      <div className="mt-9 grid gap-3 text-sm sm:grid-cols-3">
        {[
          ["Cited answers", "Every fact points back to its page. No made-up answers."],
          ["English + हिंदी", "Ask in either language; answers follow your choice."],
          ["Exam tools built in", "Summary, flashcards and MCQ quiz from the same chapter."],
        ].map(([title, body]) => (
          <div key={title} className="rounded-lg2 border border-hairline/60 bg-card p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-soft">
            <p className="font-medium text-ink">{title}</p>
            <p className="mt-1 leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </div>

      <p className="mt-10 text-center text-sm text-muted lg:hidden">
        Created with <span className="text-primary">❤</span> by Sushil
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function renderWithCitations(
  text: string,
  onCitation: (page: number) => void,
): ReactNode[] {
  const parts = text.split(/(\[p\.\s*\d+\])/g);
  return parts.map((part, i) => {
    const m = part.match(/\[p\.\s*(\d+)\]/);
    if (m) {
      return (
        <button
          key={i}
          onClick={() => onCitation(Number(m[1]))}
          className="mx-0.5 inline-flex -translate-y-px items-center rounded-full bg-primary/12 px-2 py-0.5 align-middle font-mono text-[11px] font-medium text-primaryactive transition hover:bg-primary hover:text-white dark:text-amber dark:hover:text-white"
          title="View source passage"
        >
          p. {m[1]}
        </button>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function ChatPanel(props: {
  messages: ChatMessage[];
  sending: boolean;
  input: string;
  setInput: (v: string) => void;
  onSend: () => void;
  onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  suggestions: string[];
  onSuggest: (q: string) => void;
  onCopy: (t: string) => void;
  onCitation: (msg: ChatMessage, page: number) => void;
  onSource: (s: Source) => void;
  chatDocCount: number;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
}) {
  const {
    messages,
    sending,
    input,
    setInput,
    onSend,
    onKey,
    suggestions,
    onSuggest,
    onCopy,
    onCitation,
    onSource,
    chatDocCount,
    chatEndRef,
  } = props;
  const [copiedId, setCopiedId] = useState<string | null>(null);

  return (
    <div>
      {messages.length === 0 ? (
        <div className="animate-fadeUp rounded-xl2 border border-hairline bg-surface p-6 sm:p-8">
          <h2 className="font-serif text-[26px] leading-tight text-ink">
            Ask anything from this chapter
          </h2>
          <p className="mt-2 max-w-[520px] text-[15px] leading-relaxed text-muted">
            Answers are grounded in your document only, with page citations
            you can tap to see the exact passage.
            {chatDocCount > 1 &&
              ` Searching ${chatDocCount} ticked documents together.`}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {suggestions.map((q) => (
              <button
                key={q}
                onClick={() => onSuggest(q)}
                className="rounded-full border border-hairline bg-canvas px-4 py-2 text-sm text-body transition hover:border-primary hover:text-primary"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="space-y-6 pb-2">
          {messages.map((m) =>
            m.role === "user" ? (
              <li key={m.id} className="flex justify-end animate-fadeUp">
                <div className="max-w-[92%] rounded-xl2 rounded-br-md2 bg-primary px-5 py-3.5 text-[15px] leading-relaxed text-white shadow-soft sm:max-w-[75%]">
                  {m.text}
                </div>
              </li>
            ) : (
              <li key={m.id} className="animate-fadeUp">
                <div className="rounded-xl2 rounded-bl-md2 border border-hairline bg-surface px-5 py-4 shadow-soft">
                  <div className="whitespace-pre-wrap text-[15.5px] leading-[1.65] text-body">
                    {renderWithCitations(m.text, (page) => onCitation(m, page))}
                  </div>
                  {m.mode === "extractive" && (
                    <p className="mt-3 border-t border-hairline pt-3 text-[13px] text-muted">
                      Extractive mode — quoted from your document. Add a
                      Gemini key in Settings for AI-written answers.
                    </p>
                  )}
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {m.sources.map((s) => (
                        <button
                          key={s.chunkId}
                          onClick={() => onSource(s)}
                          className="inline-flex max-w-full items-center gap-2 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-body transition hover:border-primary hover:text-primary"
                          title="View source passage"
                        >
                          <FileIcon className="h-3.5 w-3.5 text-primary" />
                          <span className="max-w-[130px] truncate sm:max-w-[180px]">{s.docName}</span>
                          <span className="shrink-0 whitespace-nowrap font-mono text-muted">
                            p. {s.page} · {Math.round(s.score * 100)}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={() => {
                        onCopy(m.text);
                        setCopiedId(m.id);
                        window.setTimeout(() => setCopiedId(null), 1600);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted transition hover:bg-card hover:text-ink"
                    >
                      {copiedId === m.id ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
                      {copiedId === m.id ? "Copied" : "Copy answer"}
                    </button>
                  </div>
                </div>
              </li>
            ),
          )}
          {sending && (
            <li className="animate-fadeUp">
              <div className="inline-flex items-center gap-3 rounded-xl2 rounded-bl-md2 border border-hairline bg-surface px-5 py-4 text-sm text-muted">
                <span className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-2 w-2 animate-pulseDot rounded-full bg-primary"
                      style={{ animationDelay: `${i * 0.18}s` }}
                    />
                  ))}
                </span>
                Searching your document…
              </div>
            </li>
          )}
        </ol>
      )}
      <div ref={chatEndRef} />

      <div className="sticky bottom-3 mt-8 sm:bottom-4">
        <div className="flex items-end gap-2 rounded-xl2 border border-hairline bg-canvas p-2 shadow-lift transition focus-within:border-primary">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            rows={2}
            placeholder="Ask from your notes… e.g. What is chlorophyll? / प्रकाश संश्लेषण क्या है?"
            className="max-h-36 min-h-[52px] flex-1 resize-none bg-transparent px-3 py-2 text-[15.5px] leading-relaxed text-ink outline-none placeholder:text-muted"
            aria-label="Your question"
          />
          <button
            onClick={onSend}
            disabled={sending || !input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg2 bg-primary text-white transition hover:bg-primaryactive disabled:cursor-not-allowed disabled:bg-creamstrong disabled:text-muted"
            aria-label="Send question"
          >
            <SendIcon />
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-muted">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function highlight(text: string, query: string): ReactNode[] {
  if (!query.trim()) return [text];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "ig"));
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={i}>{part}</mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

function SearchPanel({
  docs,
  onSource,
}: {
  docs: StudyDoc[];
  onSource: (s: Source) => void;
}) {
  const [query, setQuery] = useState("");
  const hits = useMemo(() => searchDocs(docs, query), [docs, query]);

  return (
    <div className="animate-fadeUp">
      <h2 className="font-serif text-[28px] leading-tight tracking-[-0.3px] text-ink">
        Search inside your notes
      </h2>
      <div className="mt-5 flex items-center gap-3 rounded-lg2 border border-hairline bg-canvas px-4 py-1 shadow-soft transition focus-within:border-primary">
        <SearchIcon className="h-5 w-5 shrink-0 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a word or phrase, e.g. chlorophyll"
          className="h-12 flex-1 bg-transparent text-[15.5px] text-ink outline-none placeholder:text-muted"
          aria-label="Search query"
          autoFocus
        />
        {query && (
          <button
            onClick={() => setQuery("")}
            className="rounded-md p-1.5 text-muted hover:text-ink"
            aria-label="Clear search"
          >
            <XIcon className="h-4 w-4" />
          </button>
        )}
      </div>

      {query.trim().length >= 2 && (
        <p className="mt-4 text-sm text-muted">
          {hits.length === 0
            ? `No matches for “${query}” in the selected document(s).`
            : `${hits.length} passage${hits.length === 1 ? "" : "s"} found. Tap one to open it.`}
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {hits.map((hit) => (
          <li key={hit.chunk.id}>
            <button
              onClick={() =>
                onSource({
                  chunkId: hit.chunk.id,
                  docId: hit.chunk.docId,
                  docName: hit.docName,
                  page: hit.chunk.page,
                  score: 1,
                  text: hit.chunk.text,
                })
              }
              className="w-full rounded-lg2 border border-hairline bg-surface p-5 text-left transition hover:border-primary"
            >
              <span className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[1.2px] text-muted">
                <span className="max-w-[260px] truncate">{hit.docName}</span>
                <span>· p. {hit.chunk.page}</span>
                <span className="rounded-full bg-card px-2 py-0.5 normal-case tracking-normal">
                  {hit.count} match{hit.count === 1 ? "" : "es"}
                </span>
              </span>
              <span className="mt-2 line-clamp-4 block text-[15px] leading-relaxed text-body">
                {highlight(hit.chunk.text, query.trim())}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {query.trim().length < 2 && (
        <div className="mt-8 rounded-lg2 border border-dashed border-hairline p-6 text-center text-sm leading-relaxed text-muted">
          Search runs over the ticked document(s) in your library.
          <br />
          Matches are highlighted, with the page number for each passage.
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SourcePanel({
  source,
  onClose,
}: {
  source: Source;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 xl:static xl:z-auto">
      <button
        className="absolute inset-0 bg-black/40 xl:hidden"
        onClick={onClose}
        aria-label="Close source panel"
      />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col sm:w-[380px] border-l border-hairline bg-surface shadow-lift xl:static xl:h-full xl:shadow-none">
        <div className="flex items-start justify-between gap-3 border-b border-hairline p-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-muted">
              Source passage
            </p>
            <p className="mt-1.5 truncate font-medium text-ink">{source.docName}</p>
            <p className="mt-1 font-mono text-xs text-muted">
              Page {source.page}
              {source.score < 1 &&
                ` · relevance ${Math.round(source.score * 100)}%`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-muted transition hover:bg-card hover:text-ink"
            aria-label="Close source"
          >
            <XIcon />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <div className="rounded-lg2 bg-darksurface p-5">
            <p className="whitespace-pre-wrap font-mono text-[13.5px] leading-[1.7] text-[#faf9f5]">
              {source.text}
            </p>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-muted">
            This is the exact passage the answer was grounded in. If it does
            not support the answer, the answer should not be trusted — that
            check is the point of citations.
          </p>
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SettingsModal({
  apiKey,
  onSave,
  onClose,
}: {
  apiKey: string;
  onSave: (key: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(apiKey);
  const [show, setShow] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <button
        className="absolute inset-0 bg-black/45"
        onClick={onClose}
        aria-label="Close settings"
      />
      <div className="relative max-h-[92dvh] w-full max-w-[520px] animate-fadeUp overflow-y-auto rounded-t-xl2 border border-hairline bg-canvas p-6 shadow-lift sm:rounded-xl2 sm:p-8">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-serif text-[26px] leading-tight text-ink">
              Settings
            </h2>
            <p className="mt-1 text-sm text-muted">
              Mode:{" "}
              <span className="font-medium text-ink">
                {apiKey ? "AI mode · Gemini" : "Extractive mode"}
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-muted hover:text-ink"
            aria-label="Close"
          >
            <XIcon />
          </button>
        </div>

        <label className="mt-6 block text-sm font-medium text-ink">
          Gemini API key (optional)
        </label>
        <div className="mt-2 flex gap-2">
          <input
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste your key…"
            className="h-11 min-w-0 flex-1 rounded-md2 border border-hairline bg-surface px-3.5 font-mono text-sm text-ink outline-none transition focus:border-primary"
            autoComplete="off"
          />
          <button
            onClick={() => setShow((s) => !s)}
            className="shrink-0 rounded-md2 border border-hairline bg-canvas px-3.5 text-sm font-medium text-ink transition hover:border-primary hover:text-primary"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          With a key, Gemini writes answers from the retrieved passages
          (model: <span className="font-mono">gemini-2.5-flash</span>) and
          generates summaries, flashcards and quizzes. Without one, StudyDoc
          AI quotes and builds everything directly from your document —
          nothing is made up either way.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          Your key is stored only in this browser (localStorage) and sent
          only to this app&apos;s server route to call Gemini. Get a free key
          at{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            aistudio.google.com/apikey
          </a>
          .
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <button
            onClick={() => onSave(value.trim())}
            className="rounded-md2 bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primaryactive"
          >
            Save key
          </button>
          {apiKey && (
            <button
              onClick={() => onSave("")}
              className="rounded-md2 border border-hairline bg-canvas px-5 py-2.5 text-sm font-medium text-ink transition hover:border-error hover:text-error"
            >
              Remove key
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-md2 px-4 py-2.5 text-sm font-medium text-muted transition hover:text-ink"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
