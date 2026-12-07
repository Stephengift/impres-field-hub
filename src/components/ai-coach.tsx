"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Plus, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CoachRequest, CoachResponse } from "@/lib/coach";

const MIN_RATINGS = 3;

export function AICoach({
  request,
  ratedCount,
  addedActions,
  onAddAction,
}: {
  request: CoachRequest | null; // null until a rep is selected
  ratedCount: number;
  addedActions: string[];
  onAddAction: (text: string) => void;
}) {
  const [plan, setPlan] = useState<CoachResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  // Editable copies of the suggestions: the manager has the final word.
  const [draftActions, setDraftActions] = useState<string[]>([]);
  const [draftMessage, setDraftMessage] = useState("");

  const ready = request !== null && ratedCount >= MIN_RATINGS;

  async function generate() {
    if (!request) return;
    setLoading(true);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = (await res.json()) as CoachResponse;
      setPlan(next);
      setDraftActions(next.actions);
      setDraftMessage(next.followUpMessage);
    } catch {
      toast.error("Couldn't generate suggestions. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copyMessage() {
    if (!plan) return;
    await navigator.clipboard.writeText(draftMessage);
    setCopied(true);
    toast.success("Follow-up message copied");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-[#c7d7fb]">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-[#1a73e8] via-[#3b6ff0] to-[#5b4fe6] px-4 py-3 text-white">
        <span className="flex size-8 items-center justify-center rounded-full bg-white/20">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">AI coaching assistant</p>
          <p className="text-xs text-white/80">Turns your ratings and notes into action items and a follow-up message.</p>
        </div>
        <Button
          onClick={generate}
          disabled={!ready || loading}
          className="h-9 bg-white px-4 font-semibold text-[#1a73e8] hover:bg-white/90 disabled:opacity-60"
        >
          {loading ? <Loader2 className="animate-spin" /> : plan ? <RefreshCw /> : <Sparkles />}
          {loading ? "Thinking…" : plan ? "Regenerate" : "Suggest coaching plan"}
        </Button>
      </div>

      {/* Body */}
      <div className="space-y-4 bg-white/70 p-4">
        {!plan && !loading && (
          <p className="text-sm text-slate-500">
            {ready
              ? "Ready when you are. Click “Suggest coaching plan”."
              : `Select a representative and rate at least ${MIN_RATINGS} skills to get suggestions.`}
          </p>
        )}

        {loading && (
          <div className="space-y-2" aria-label="Generating suggestions">
            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-slate-200" />
          </div>
        )}

        {plan && !loading && (
          <>
            <p className="text-sm text-slate-700">{plan.summary}</p>

            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                Suggested action items <span className="font-normal normal-case tracking-normal text-slate-400">· click to edit, then Add</span>
              </p>
              <ul className="mt-2 space-y-2">
                {draftActions.map((a, i) => {
                  const text = a.trim();
                  const added = text !== "" && addedActions.includes(text);
                  return (
                    <li key={i} className="flex items-start gap-2 rounded-xl bg-white px-2 py-1.5 ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-brand/40">
                      <textarea
                        value={a}
                        rows={1}
                        onChange={(e) => setDraftActions((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                        aria-label={`Suggested action ${i + 1}`}
                        className="field-sizing-content min-h-8 flex-1 resize-none bg-transparent px-1.5 py-1 text-sm text-slate-700 outline-none"
                      />
                      <button
                        onClick={() => onAddAction(text)}
                        disabled={added || text === ""}
                        className={cn(
                          "mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-default",
                          added ? "bg-[#e6f4ea] text-[#137333]" : "bg-brand-50 text-brand-dark hover:bg-[#d2e3fc] disabled:opacity-50",
                        )}
                      >
                        {added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                        {added ? "Added" : "Add"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Draft follow-up message <span className="font-normal normal-case tracking-normal text-slate-400">· editable</span>
                </p>
                <div className="flex items-center gap-3">
                  {draftMessage !== plan.followUpMessage && (
                    <button
                      onClick={() => setDraftMessage(plan.followUpMessage)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-ink"
                    >
                      <RotateCcw className="size-3.5" /> Reset
                    </button>
                  )}
                  <button onClick={copyMessage} className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-dark">
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <textarea
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                aria-label="Draft follow-up message to the rep"
                className="mt-2 field-sizing-content min-h-40 w-full resize-y rounded-xl bg-white px-3 py-2.5 text-sm text-slate-700 ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>

            <p className="text-xs text-slate-400">
              {plan.source === "claude"
                ? "Generated by Claude. Review before sharing: you're the coach."
                : "Offline suggestions based on the lowest ratings (AI not connected). Review before sharing."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
