"use client";

import { useState, useRef, useCallback, type ChangeEvent, type ReactElement } from "react";
import { Sparkles } from "lucide-react";
import { streamSSE, callAI, type ModelId, type StreamResult, type CallResult } from "@/lib/models";
import { ModelDropdown } from "./ModelSelector";
import { Button } from "@/components/ui/Button";

type Tone  = "technical" | "conversational" | "tutorial";
type Stage = "idle" | "generating" | "done" | "error";

interface ToneOption {
  value: Tone;
  label: string;
  desc:  string;
}

const TONE_OPTIONS: readonly ToneOption[] = [
  { value: "conversational", label: "Conversational", desc: "Warm, first-person, opinionated" },
  { value: "technical",      label: "Technical",      desc: "Precise, code-heavy, detailed"    },
  { value: "tutorial",       label: "Tutorial",       desc: "Step-by-step, beginner-friendly"  },
];

interface TopicIdea {
  title: string;
  angle: string;
}

interface AiBlogWriterProps {
  onInsert?: (mdx: string) => void;
  onThumbnail?: (url: string) => void;
}

export function AiBlogWriter({ onInsert, onThumbnail }: AiBlogWriterProps): ReactElement {
  const [topic, setTopic]     = useState<string>("");
  const [outline, setOutline] = useState<string>("");
  const [tone, setTone]       = useState<Tone>("conversational");
  const [model, setModel]     = useState<ModelId>("deepseek/deepseek-chat-v3-0324");
  const [draft, setDraft]     = useState<string>("");
  const [stage, setStage]     = useState<Stage>("idle");
  const [error, setError]     = useState<string>("");
  const [showOutline, setShowOutline] = useState<boolean>(false);\n  const [topics, setTopics] = useState<TopicIdea[]>([]);\n  const [topicsLoading, setTopicsLoading] = useState<boolean>(false);\n  const [thumbnailLoading, setThumbnailLoading] = useState<boolean>(false);\n  const [thumbnailError, setThumbnailError] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);

  const generate = useCallback(async (): Promise<void> => {
    if (!topic.trim() || stage === "generating") return;
    setStage("generating");
    setDraft("");
    setError("");

    abortRef.current = new AbortController();
    let generatedContent = "";

    const result: StreamResult = await streamSSE(
      "/ai/generate/blog/stream",
      { topic: topic.trim(), outline: outline.trim() || undefined, tone, model },
      (delta: string): void => {
        generatedContent += delta;
        setDraft((prev: string): string => prev + delta);
      },
      abortRef.current.signal
    );

    if (result.ok) {
      setStage("done");
      if (onThumbnail && generatedContent.trim().length >= 80) {
        setThumbnailLoading(true);
        setThumbnailError("");
        const image: CallResult<{ coverImageUrl: string }> = await callAI<{ coverImageUrl: string }>("/ai/blog/thumbnail", {
          title: topic.trim(),
          content: generatedContent,
        });
        if (image.ok && image.data?.coverImageUrl) onThumbnail(image.data.coverImageUrl);
        else setThumbnailError(image.error ?? "The article is ready, but its cover could not be generated.");
        setThumbnailLoading(false);
      }
    } else {
      setStage("error");
      setError(result.error ?? "Generation failed.");
    }
  }, [topic, outline, tone, model, stage, onThumbnail]);

  const generateTopics = async (): Promise<void> => {
    if (topicsLoading) return;
    setTopicsLoading(true);
    const response: CallResult<TopicIdea[]> = await callAI<TopicIdea[]>("/ai/blog/topics", {
      count: 7,
      avoid: topics.map((item: TopicIdea): string => item.title),
    });
    if (response.ok && response.data) setTopics(response.data);
    else setError(response.error ?? "Could not generate topic ideas.");
    setTopicsLoading(false);
  };

  const generateThumbnail = async (): Promise<void> => {
    if (thumbnailLoading || !draft.trim()) return;
    setThumbnailLoading(true);
    setThumbnailError("");
    const response: CallResult<{ coverImageUrl: string }> = await callAI<{ coverImageUrl: string }>("/ai/blog/thumbnail", {
      title: topic.trim(),
      content: draft,
    });
    if (response.ok && response.data?.coverImageUrl) onThumbnail?.(response.data.coverImageUrl);
    else setThumbnailError(response.error ?? "Thumbnail generation failed.");
    setThumbnailLoading(false);
  };

  const stop = (): void => {
    abortRef.current?.abort();
    setStage("done");
  };

  const copy = (): void => {
    void navigator.clipboard.writeText(draft);
  };

  const handleTopicChange = (e: ChangeEvent<HTMLInputElement>): void => setTopic(e.target.value);
  const handleOutlineChange = (e: ChangeEvent<HTMLTextAreaElement>): void => setOutline(e.target.value);
  const toggleOutline = (): void => setShowOutline((prev: boolean): boolean => !prev);

  const wordCount: number = draft.split(/\s+/).filter(Boolean).length;
  const readTime:  number = Math.max(1, Math.round(wordCount / 200));

  return (
    <div className="flex flex-col gap-5">
      {/* Topic */}
      <div>
        <label className="block text-[12px] font-semibold mb-2" style={{ color: "var(--dim)" }}>
          Blog Topic *
        </label>
        <input
          value={topic}
          onChange={handleTopicChange}
          placeholder="e.g. Why I chose Fastify over Express"
          disabled={stage === "generating"}
          className="w-full px-4 py-3 rounded-xl border text-[14px] outline-none transition-all
            focus:border-(--brand) disabled:opacity-50"
          style={{ background: "var(--raised)", borderColor: "var(--rim)", color: "var(--ink)" }}
        />
        <div className="flex items-center justify-between gap-2 mt-2">
          <p className="text-[11px]" style={{ color: "var(--ghost)" }}>Not sure what to write about?</p>
          <button type="button" onClick={(): void => { void generateTopics(); }} disabled={topicsLoading} className="text-[11px] font-semibold" style={{ color: "var(--brand)" }}>
            {topicsLoading ? "Finding angles…" : "✦ Find me something to write about"}
          </button>
        </div>
        {topics.length > 0 && <div className="flex flex-col gap-2 mt-3">
          {topics.map((idea: TopicIdea): ReactElement => (
            <button key={idea.title} type="button" onClick={(): void => setTopic(idea.title)} className="text-left rounded-xl border p-3 transition-colors hover:border-(--brand)" style={{ background: "var(--raised)", borderColor: "var(--rim)" }}>
              <span className="block text-[12px] font-semibold" style={{ color: "var(--ink)" }}>{idea.title}</span>
              <span className="block text-[11px] mt-1 leading-relaxed" style={{ color: "var(--ghost)" }}>{idea.angle}</span>
            </button>
          ))}
        </div>}
      </div>

      {/* Outline toggle */}
      <div>
        <button
          type="button"
          onClick={toggleOutline}
          className="text-[12px] font-semibold flex items-center gap-1.5"
          style={{ color: "var(--brand)" }}
        >
          {showOutline ? "▼" : "▶"} Add outline (optional)
        </button>
        {showOutline && (
          <textarea
            value={outline}
            onChange={handleOutlineChange}
            placeholder="List section headings or key points to cover…"
            rows={4}
            className="w-full mt-2 px-4 py-3 rounded-xl border text-[13px] outline-none transition-all
              focus:border-(--brand) resize-y"
            style={{ background: "var(--raised)", borderColor: "var(--rim)", color: "var(--ink)" }}
          />
        )}
      </div>

      {/* Tone + Model */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-[12px] font-semibold mb-2" style={{ color: "var(--dim)" }}>Tone</p>
          <div className="flex flex-col gap-1.5">
            {TONE_OPTIONS.map(({ value, label, desc }: ToneOption): ReactElement => (
              <label
                key={value}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer transition-all"
                style={{
                  background:  tone === value ? "var(--brand-muted)" : "var(--raised)",
                  borderColor: tone === value ? "var(--brand)"        : "var(--rim)",
                }}
              >
                <input
                  type="radio"
                  value={value}
                  checked={tone === value}
                  onChange={(): void => setTone(value)}
                  className="sr-only"
                />
                <span
                  className="w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center"
                  style={{ borderColor: tone === value ? "var(--brand)" : "var(--rim)" }}
                >
                  {tone === value && <span className="w-2 h-2 rounded-full" style={{ background: "var(--brand)" }} />}
                </span>
                <span>
                  <p className="text-[12px] font-semibold" style={{ color: "var(--ink)" }}>{label}</p>
                  <p className="text-[11px]" style={{ color: "var(--ghost)" }}>{desc}</p>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[12px] font-semibold mb-2" style={{ color: "var(--dim)" }}>Model</p>
          <ModelDropdown value={model} onChange={setModel} className="w-full" />
          <p className="text-[11px] mt-1.5" style={{ color: "var(--ghost)" }}>
            Tip: DeepSeek R1 for depth, Qwen3 for technical posts, GPT-4o for polish.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <Button
          onClick={(): void => { void generate(); }}
          disabled={!topic.trim()}
          loading={stage === "generating"}
          fullWidth
          size="lg"
          icon={!(stage === "generating") && <Sparkles size={16} aria-hidden="true" />}
        >
          {stage === "generating" ? "Generating…" : "Generate Draft"}
        </Button>
        {stage === "generating" && (
          <Button variant="secondary" onClick={stop} size="lg">
            Stop
          </Button>
        )}
      </div>

      {error && (
        <p
          className="text-[12px] px-4 py-3 rounded-xl"
          style={{ background: "var(--neg-bg)", color: "var(--neg-text)" }}
        >
          {error}
        </p>
      )}

      {draft && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[12px] font-semibold" style={{ color: "var(--dim)" }}>Draft Preview</span>
              <span
                className="text-[11px] font-mono px-2 py-0.5 rounded-full"
                style={{ background: "var(--raised)", color: "var(--ghost)", border: "1px solid var(--rim)" }}
              >
                {wordCount} words · {readTime} min read
              </span>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="secondary" onClick={copy}>
                Copy MDX
              </Button>
              {stage === "done" && onThumbnail && (
                <Button size="sm" variant="secondary" onClick={(): void => { void generateThumbnail(); }} loading={thumbnailLoading}>
                  {thumbnailLoading ? "Making cover…" : "↻ Regenerate cover"}
                </Button>
              )}
              {onInsert && stage === "done" && (
                <Button size="sm" onClick={(): void => onInsert(draft)}>
                  Insert into Editor
                </Button>
              )}
            </div>
          </div>

          {thumbnailError && <p className="text-[11px]" style={{ color: "var(--neg-text)" }}>{thumbnailError}</p>}
          <pre
            className="p-4 rounded-xl text-[12px] leading-[1.7] overflow-auto max-h-100 whitespace-pre-wrap font-mono"
            style={{ background: "#14192b", color: "#c9cfe8", border: "1px solid var(--rim)" }}
          >
            {draft}
            {stage === "generating" && (
              <span
                className="inline-block w-2 h-4 ml-0.5 align-text-bottom animate-pulse"
                style={{ background: "var(--brand)" }}
              />
            )}
          </pre>
        </div>
      )}
    </div>
  );
}
