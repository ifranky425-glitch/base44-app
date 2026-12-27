import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import StagePicker from '@/components/StagePicker';
import ReflectionComposer from '@/components/ReflectionComposer';
import ReflectionCard from '@/components/ReflectionCard';

export default function Home() {
  const [stages, setStages] = useState([]);
  const [reflections, setReflections] = useState([]);
  const [stageId, setStageId] = useState('');
  const [pendingIds, setPendingIds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [stageList, reflectionList] = await Promise.all([
          base44.entities.stages.list('order', 50),
          base44.entities.reflections.list('-created_date', 50),
        ]);
        if (!active) return;
        setStages(stageList);
        setReflections(reflectionList);
        setStageId(stageList[0]?.id || '');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const stageTitle = (id) => stages.find((stage) => stage.id === id)?.title || '';

  const analyze = async (reflection) => {
    setPendingIds((prev) => [...prev, reflection.id]);
    try {
      const { data } = await base44.functions.invoke('analyzeReflection', {
        content: reflection.content,
        stageTitle: stageTitle(reflection.currentStageId),
        reflectionId: reflection.id,
      });
      const analysis = data?.analysis;
      if (analysis) {
        setReflections((prev) =>
          prev.map((item) =>
            item.id === reflection.id ? { ...item, aiAnalysis: analysis } : item
          )
        );
      }
    } catch (err) {
      // The entry is saved; the detail page offers to generate the insight again.
    } finally {
      setPendingIds((prev) => prev.filter((id) => id !== reflection.id));
    }
  };

  const handleSave = async (content) => {
    const created = await base44.entities.reflections.create({
      content,
      currentStageId: stageId,
      timestamp: new Date().toISOString(),
    });
    setReflections((prev) => [created, ...prev]);
    analyze(created);
  };

  return (
    <div>
      <section className="border-b border-border/60 bg-gradient-to-b from-secondary/60 to-background">
        <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary/70">
            Consent-based reconnection
          </p>
          <h1 className="mt-3 max-w-2xl font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Where are you today?
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            Reconnecting with someone is not a straight line. Pick the stage you are in, write
            what is true for you right now, and take the next step only when it feels safe.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-10 sm:px-6">
        <section>
          <h2 className="font-heading text-lg font-semibold">Your stage</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            You can move backwards at any time. Pausing is a valid step.
          </p>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((key) => (
                <div key={key} className="h-[7.5rem] animate-pulse rounded-2xl bg-secondary/70" />
              ))}
            </div>
          ) : (
            <StagePicker stages={stages} value={stageId} onChange={setStageId} />
          )}
        </section>

        <ReflectionComposer stageId={stageId} onSave={handleSave} />

        <section>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="font-heading text-lg font-semibold">Reflection log</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Newest first, so you can see how your boundaries have shifted.
              </p>
            </div>
            {reflections.length ? (
              <span className="shrink-0 text-xs text-muted-foreground">
                {reflections.length} {reflections.length === 1 ? 'entry' : 'entries'}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[0, 1].map((key) => (
                <div key={key} className="h-36 animate-pulse rounded-2xl bg-secondary/70" />
              ))}
            </div>
          ) : reflections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
              <p className="font-heading text-base font-semibold">Nothing logged yet</p>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Your first entry can be as short as a sentence. Start with what feels safest
                to name.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reflections.map((reflection) => (
                <ReflectionCard
                  key={reflection.id}
                  reflection={reflection}
                  stageTitle={stageTitle(reflection.currentStageId)}
                  pending={pendingIds.includes(reflection.id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}