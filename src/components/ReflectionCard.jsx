import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import InsightPanel from '@/components/InsightPanel';

export function formatReflectionDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function ReflectionCard({ reflection, stageTitle, pending, onRetry }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(28,42,38,0.04)] transition hover:border-primary/30">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {stageTitle ? (
          <span className="rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground">
            {stageTitle}
          </span>
        ) : null}
        <span>{formatReflectionDate(reflection.timestamp || reflection.created_date)}</span>
      </div>

      <p className="line-clamp-4 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
        {reflection.content}
      </p>

      {pending || reflection.aiAnalysis ? (
        <div className="mt-4">
          <InsightPanel
            analysis={reflection.aiAnalysis}
            pending={pending}
            onRetry={onRetry}
            compact
          />
        </div>
      ) : null}

      <Link
        to={`/reflections/${reflection.id}`}
        className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        Read full entry
        <ArrowUpRight className="h-3.5 w-3.5" />
      </Link>
    </article>
  );
}