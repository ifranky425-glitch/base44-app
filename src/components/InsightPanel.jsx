import React from 'react';
import { AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function InsightPanel({ analysis, pending, onRetry, compact = false }) {
  if (pending) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-secondary/70 px-3 py-2.5 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Reading your reflection…
      </div>
    );
  }

  if (analysis) {
    return (
      <div className="rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-3">
        <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          Insight
        </p>
        <p
          className={`text-sm leading-relaxed text-foreground/85 ${
            compact ? 'line-clamp-3' : ''
          }`}
        >
          {analysis}
        </p>
      </div>
    );
  }

  if (!onRetry) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary/70 px-3 py-2.5 text-xs text-muted-foreground">
      <AlertCircle className="h-3.5 w-3.5" />
      <span>No insight for this entry yet.</span>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto p-0 text-xs font-medium"
        onClick={onRetry}
      >
        Generate one
      </Button>
    </div>
  );
}