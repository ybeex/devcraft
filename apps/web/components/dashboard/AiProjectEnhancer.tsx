"use client";

import { useState, type ChangeEvent, type ReactElement } from "react";
import { Sparkles, Check, ExternalLink } from "lucide-react";
import { callAI, type CallResult } from "@/lib/models";
import { Button } from "@/components/ui/Button";
import type { Era, ProjectCodeExample } from "@devcraft/types";

interface InspectedProject {
  title: string;
  slug: string;
  tagline: string;
  description: string;
  era: Era;
  problem: string;
  solution: string;
  impact: string;
  techStack: string[];
  metrics: Record<string, string | number> | null;
  codeExamples: ProjectCodeExample[];
  liveUrl: string;
  githubUrl: string;
}

interface AiProjectEnhancerProps {
  onApply?: (fields: InspectedProject) => void;
}

export function AiProjectEnhancer({ onApply }: AiProjectEnhancerProps): ReactElement {
  const [demoUrl, setDemoUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [result, setResult] = useState<InspectedProject | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);

  const inspect = async (): Promise<void> => {
    if (!demoUrl.trim() || !githubUrl.trim() || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    setApplied(false);
    const response: CallResult<InspectedProject> = await callAI<InspectedProject>("/ai/projects/inspect", {
      demoUrl: demoUrl.trim(),
      githubUrl: githubUrl.trim(),
    });
    if (response.ok && response.data) setResult(response.data);
    else setError(response.error ?? "Project inspection failed.");
    setLoading(false);
  };

  const apply = (): void => {
    if (!result || !onApply) return;
    onApply(result);
    setApplied(true);
  };

  const handleDemoChange = (event: ChangeEvent<HTMLInputElement>): void => setDemoUrl(event.target.value);
  const handleGithubChange = (event: ChangeEvent<HTMLInputElement>): void => setGithubUrl(event.target.value);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[12px] leading-relaxed" style={{ color: "var(--dim)" }}>
        Paste the two links. AI reads the repository README and project metadata, then drafts the portfolio fields for your review.
      </p>
      <div>
        <label className="block text-[12px] font-semibold mb-1.5" style={{ color: "var(--dim)" }}>Live demo URL</label>
        <input value={demoUrl} onChange={handleDemoChange} type="url" placeholder="https://your-project.vercel.app" className="w-full px-3 py-2.5 rounded-xl border text-[13px] outline-none focus:border-(--brand)" style={{ background: "var(--raised)", borderColor: "var(--rim)", color: "var(--ink)" }} />
      </div>
      <div>
        <label className="block text-[12px] font-semibold mb-1.5" style={{ color: "var(--dim)" }}>GitHub repository URL</label>
        <input value={githubUrl} onChange={handleGithubChange} type="url" placeholder="https://github.com/you/project" className="w-full px-3 py-2.5 rounded-xl border text-[13px] outline-none focus:border-(--brand)" style={{ background: "var(--raised)", borderColor: "var(--rim)", color: "var(--ink)" }} />
      </div>
      <Button onClick={(): void => { void inspect(); }} disabled={!demoUrl.trim() || !githubUrl.trim()} loading={loading} icon={!loading && <Sparkles size={15} />}>
        {loading ? "Reading repository…" : "Generate project details"}
      </Button>
      {error && <p role="alert" className="text-[12px] px-3 py-2 rounded-lg" style={{ background: "var(--neg-bg)", color: "var(--neg-text)" }}>{error}</p>}
      {result && (
        <div className="rounded-xl border p-4 flex flex-col gap-3" style={{ borderColor: "var(--rim)", background: "var(--raised)" }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-[14px]" style={{ color: "var(--ink)" }}>{result.title}</p>
              <p className="text-[11px] mt-1" style={{ color: "var(--ghost)" }}>{result.techStack.join(" · ") || "No stack detected"} · {result.era}</p>
            </div>
            <a href={result.githubUrl} target="_blank" rel="noreferrer" aria-label="Open GitHub repository" style={{ color: "var(--brand)" }}><ExternalLink size={15} /></a>
          </div>
          <p className="text-[12px] leading-relaxed" style={{ color: "var(--dim)" }}>{result.tagline}</p>
          <p className="text-[12px] leading-relaxed" style={{ color: "var(--dim)" }}>{result.description}</p>
          <p className="text-[11px]" style={{ color: "var(--ghost)" }}>AI leaves unverified metrics and code samples empty. Check every generated field before publishing.</p>
          <Button onClick={apply} disabled={applied}>
            {applied ? <><Check size={14} /> Applied to project form</> : "Apply generated fields"}
          </Button>
        </div>
      )}
    </div>
  );
}
