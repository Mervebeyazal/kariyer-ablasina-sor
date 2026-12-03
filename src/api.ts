import type { DraftRequest, DraftResponse } from "../shared/draft";
import type { TurnRequest, TurnResponse } from "../shared/types";

export async function postTurn(req: TurnRequest, signal: AbortSignal): Promise<TurnResponse> {
  const res = await fetch("/api/turn", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as TurnResponse;
}

export async function postDraft(req: DraftRequest, signal: AbortSignal): Promise<DraftResponse> {
  const res = await fetch("/api/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DraftResponse;
}

export interface Health { mode: "jev" | "demo"; model: string | null; media: number; host: { name?: string; approved: boolean }; voice: { label: string; files: number; wait: string | null } | null; draft: { debounceMs: number; minGapMs: number }; llm?: { model: string } | null; idle?: { delays: number[]; lines: { id: string; say: string; voice?: string[] }[] } }
export async function getHealth(): Promise<Health> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("health");
  return res.json();
}

export interface LeadReply { seq: number; text?: string; model?: string; latency_ms?: number; error?: string }
export async function postLead(req: { session: string; seq: number; question: string; text: string }, signal: AbortSignal): Promise<LeadReply> {
  const res = await fetch("/api/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as LeadReply;
}
