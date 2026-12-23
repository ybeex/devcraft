"use client";

import { useState, type ReactElement } from "react";
import { Check, CircleAlert, LoaderCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { callAI, type CallResult } from "@/lib/models";
import { adminApi } from "@/lib/api";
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

interface IntakeRow {
  id: number;
  demoUrl: string;
  githubUrl: string;
  status: "idle" | "loading" | "ready" | "error" | "saved" | "save-error";
  selected: boolean;
  result?: InspectedProject;
  error?: string;
}

interface BulkProjectIntakeProps {
  onSaved: (count: number) => void;
}

function parseRows(value: string): IntakeRow[] {
  return value.split("\n").map((line, index) => {
    const [demoUrl = "", githubUrl = ""] = line.split("|").map((part) => part.trim());
    return { id: index + 1, demoUrl, githubUrl, status: "idle", selected: true };
  }).filter((row) => row.demoUrl || row.githubUrl);
}

export function BulkProjectIntake({ onSaved }: BulkProjectIntakeProps): ReactElement {
  const [input, setInput] = useState("");
  const [rows, setRows] = useState<IntakeRow[]>([]);
  const [inspecting, setInspecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const inspect = async (): Promise<void> => {
    const parsed = parseRows(input);
    if (parsed.length === 0) {
      setMessage("Add at least one demo and GitHub URL pair.");
      return;
    }
    if (parsed.length > 8) {
      setMessage("A batch can contain up to 8 projects. Split larger lists into separate batches.");
      return;
    }
    const invalid = parsed.find((row) => {
      try {
        const demo = new URL(row.demoUrl);
        const github = new URL(row.githubUrl);
        return demo.protocol !== "https:" || github.protocol !== "https:" || github.hostname !== "github.com" || github.pathname.split("/").filter(Boolean).length < 2;
      } catch {
        return true;
      }
    });
    if (invalid) {
      setMessage("Every line needs a valid HTTPS demo URL and a GitHub repository URL.");
      return;
    }

    setInspecting(true);
    setMessage("");
    setRows(parsed.map((row) => ({ ...row, status: "loading" })));
    const results = await Promise.all(parsed.map(async (row): Promise<IntakeRow> => {
      const response: CallResult<InspectedProject> = await callAI<InspectedProject>("/ai/projects/inspect", {
        demoUrl: row.demoUrl,
        githubUrl: row.githubUrl,
      });
      return response.ok && response.data
        ? { ...row, status: "ready", result: response.data, selected: true }
        : { ...row, status: "error", error: response.error ?? "Inspection failed.", selected: false };
    }));
    setRows(results);
    setInspecting(false);
  };

  const toggleSelected = (id: number): void => {
    setRows((current) => current.map((row) => row.id === id ? { ...row, selected: !row.selected } : row));
  };

  const removeRow = (id: number): void => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  const saveSelected = async (): Promise<void> => {
    const selected = rows.filter((row) => row.selected && row.result && (row.status === "ready" || row.status === "save-error"));
    if (selected.length === 0) {
      setMessage("Select at least one successfully inspected project.");
      return;
    }

    setSaving(true);
    setMessage("");
    let saved = 0;
    for (const row of selected) {
      const project = row.result!;
      const response = await adminApi.projects.create({
        ...project,
        thumbnailUrl: null,
        galleryUrls: [],
        featured: false,
        published: false,
        displayOrder: 0,
      });
      if (response.ok) {
        saved += 1;
        setRows((current) => current.map((item) => item.id === row.id ? { ...item, status: "saved" } : item));
      } else {
        setRows((current) => current.map((item) => item.id === row.id ? {
          ...item,
          status: "save-error",
          error: response.error ?? "Could not save this project.",
        } : item));
      }
    }
    setSaving(false);
    if (saved > 0) onSaved(saved);
    const failed = selected.length - saved;
    setMessage(failed === 0
      ? `Added ${saved} project${saved === 1 ? "" : "s"} as unpublished drafts.`
      : `Added ${saved}; ${failed} could not be saved. Review the errors and retry those projects.`);
  };

  const addAnother = (): void => {
    setInput((current) => current ? `${current.replace(/\s+$/, "")}\nhttps://demo.example | https://github.com/owner/repository` : "https://demo.example | https://github.com/owner/repository");
  };

  const readyCount = rows.filter((row) => (row.status === "ready" || row.status === "save-error") && row.selected).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-[13px] leading-relaxed" style={{ color: "var(--dim)" }}>
          Add several projects in one go. Put one pair on each line, separated by a vertical bar. AI reads each repository and drafts its portfolio details.
        </p>
        <p className="text-[11px] mt-2" style={{ color: "var(--ghost)" }}>
          Format: demo URL | GitHub repository URL · Up to 8 projects per batch.
        </p>
      </div>

      <textarea
        value={input}
        onChange={(event) => setInput(event.target.value)}
        rows={Math.max(5, Math.min(12, input.split("\n").length + 1))}
        placeholder={"https://devrent.app | https://github.com/you/devrent\nhttps://another-demo.vercel.app | https://github.com/you/another-project"}
        disabled={inspecting || rows.length > 0}
        className="w-full px-3 py-3 rounded-xl border text-[12px] font-mono outline-none focus:border-(--brand) resize-y"
        style={{ background: "var(--raised)", borderColor: "var(--rim)", color: "var(--ink)" }}
      />

      {rows.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={addAnother} icon={<Plus size={14} />}>Add example row</Button>
          <Button onClick={() => { void inspect(); }} disabled={!input.trim() || inspecting} loading={inspecting} icon={!inspecting && <Sparkles size={15} />}>
            {inspecting ? "Inspecting repositories…" : "Inspect projects"}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] font-semibold" style={{ color: "var(--ink)" }}>
              {rows.filter((row) => row.status === "ready" || row.status === "saved").length} of {rows.length} inspected
            </p>
            <button type="button" onClick={() => { setRows([]); setMessage(""); }} disabled={saving || inspecting} className="text-[12px] font-semibold" style={{ color: "var(--brand)" }}>
              Start another batch
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {rows.map((row) => (
              <div key={row.id} className="rounded-xl border p-4 flex flex-col gap-3" style={{ borderColor: "var(--rim)", background: "var(--raised)" }}>
                <div className="flex items-start gap-3">
                  {row.status !== "saved" && row.status !== "error" && (
                    <input type="checkbox" checked={row.selected} onChange={() => toggleSelected(row.id)} disabled={saving || row.status !== "ready"} className="mt-1" aria-label={`Select project ${row.id}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold break-all" style={{ color: "var(--ink)" }}>
                      {row.result?.title ?? row.githubUrl}
                    </p>
                    <p className="text-[11px] mt-1 break-all" style={{ color: "var(--ghost)" }}>{row.githubUrl}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {row.status === "loading" && <LoaderCircle size={15} className="animate-spin" style={{ color: "var(--brand)" }} />}
                    {row.status === "ready" && <span className="text-[10px] font-semibold" style={{ color: "var(--pos-text)" }}>Ready</span>}
                    {row.status === "saved" && <Check size={16} style={{ color: "var(--pos-text)" }} />}
                    {(row.status === "error" || row.status === "save-error") && <CircleAlert size={16} style={{ color: "var(--neg-text)" }} />}
                    {row.status !== "saved" && !saving && (
                      <button type="button" onClick={() => removeRow(row.id)} aria-label="Remove project" className="p-1" style={{ color: "var(--ghost)" }}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
                {row.result && (
                  <div className="flex flex-col gap-1 pl-6">
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--dim)" }}>{row.result.tagline}</p>
                    <p className="text-[11px]" style={{ color: "var(--ghost)" }}>{row.result.techStack.join(" · ") || "Stack not detected"} · {row.result.era}</p>
                    <p className="text-[11px] leading-relaxed" style={{ color: "var(--ghost)" }}>{row.result.description}</p>
                  </div>
                )}
                {row.error && <p role="alert" className="text-[11px]" style={{ color: "var(--neg-text)" }}>{row.error}</p>}
                {row.status === "saved" && <p className="text-[11px]" style={{ color: "var(--pos-text)" }}>Saved as an unpublished draft.</p>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { void saveSelected(); }} disabled={saving || readyCount === 0} loading={saving}>
              {saving ? "Adding projects…" : `Add ${readyCount} selected project${readyCount === 1 ? "" : "s"}`}
            </Button>
            <Button variant="secondary" onClick={() => { setRows([]); setMessage(""); }} disabled={saving}>Clear results</Button>
          </div>
        </>
      )}

      {message && <p role="status" className="text-[12px] px-3 py-2 rounded-lg" style={{ background: "var(--raised)", color: "var(--dim)" }}>{message}</p>}
      <p className="text-[11px] leading-relaxed" style={{ color: "var(--ghost)" }}>
        Projects are saved as unpublished drafts. AI-generated details should be checked and edited before you publish them. Metrics and code examples are not invented.
      </p>
    </div>
  );
}
