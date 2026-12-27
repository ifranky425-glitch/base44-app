import React, { useState } from 'react';
import { Feather } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const MAX_LENGTH = 2000;

export default function ReflectionComposer({ stageId, onSave }) {
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const trimmed = content.trim();
  const canSubmit = Boolean(trimmed && stageId && !saving);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError('');
    try {
      await onSave(trimmed);
      setContent('');
    } catch (err) {
      setError('That did not save. Please try again in a moment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(28,42,38,0.04)] sm:p-6"
    >
      <label
        htmlFor="reflection"
        className="flex items-center gap-2 text-sm font-medium text-foreground"
      >
        <Feather className="h-4 w-4 text-primary" />
        Your reflection
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Only what you choose to write. There is no right way to do this.
      </p>

      <Textarea
        id="reflection"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={MAX_LENGTH}
        rows={5}
        placeholder="How do you feel about where you are right now? What boundaries do you need, and what would feel safe?"
        className="mt-3 resize-none bg-background text-[15px] leading-relaxed"
      />

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-muted-foreground">
          {content.length} / {MAX_LENGTH}
        </span>
        <Button type="submit" disabled={!canSubmit}>
          {saving ? 'Saving…' : 'Save reflection'}
        </Button>
      </div>

      {!stageId ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Choose a stage above to log your reflection.
        </p>
      ) : null}

      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
    </form>
  );
}