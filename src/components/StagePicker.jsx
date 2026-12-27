import React from 'react';

export default function StagePicker({ stages, value, onChange }) {
  if (!stages.length) return null;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {stages.map((stage, index) => {
        const active = stage.id === value;
        return (
          <button
            key={stage.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(stage.id)}
            className={`rounded-2xl border p-4 text-left transition ${
              active
                ? 'border-primary bg-primary/[0.06] shadow-sm'
                : 'border-border bg-card hover:border-primary/30'
            }`}
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground'
              }`}
            >
              {index + 1}
            </span>
            <span className="mt-3 block font-heading text-[15px] font-semibold leading-snug">
              {stage.title}
            </span>
            {stage.description ? (
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {stage.description}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}