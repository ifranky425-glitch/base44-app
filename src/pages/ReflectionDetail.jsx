import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import InsightPanel from '@/components/InsightPanel';
import { formatReflectionDate } from '@/components/ReflectionCard';

export default function ReflectionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [reflection, setReflection] = useState(null);
  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [record, stageList] = await Promise.all([
          base44.entities.reflections
            .get(id)
            .catch((e) => (e.status === 404 ? null : Promise.reject(e))),
          base44.entities.stages.list('order', 50),
        ]);
        if (!active) return;
        setReflection(record);
        setStages(stageList);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  const notFound = !loading && !reflection;

  useEffect(() => {
    if (!notFound) return undefined;
    const meta = document.createElement('meta');
    meta.name = 'prerender-status-code';
    meta.content = '404';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, [notFound]);

  const generateInsight = async () => {
    if (!reflection) return;
    setPending(true);
    try {
      const { data } = await base44.functions.invoke('analyzeReflection', {
        reflectionId: reflection.id,
      });
      if (data?.analysis) {
        setReflection((prev) => ({ ...prev, aiAnalysis: data.analysis }));
      }
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (!reflection) return;
    if (!window.confirm('Delete this reflection? This cannot be undone.')) return;
    setDeleting(true);
    await base44.entities.reflections.delete(reflection.id);
    navigate('/');
  };

  const stageTitle = reflection
    ? stages.find((stage) => stage.id === reflection.currentStageId)?.title || ''
    : '';

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-12 sm:px-6">
        <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
        <div className="h-48 animate-pulse rounded-2xl bg-secondary/70" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-20 text-center sm:px-6">
        <h1 className="font-heading text-2xl font-semibold">This reflection is not here</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been deleted, or the link may be incomplete.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/">Back to your log</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to your log
      </Link>

      <article className="mt-5 rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(28,42,38,0.04)] sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {stageTitle ? (
            <span className="rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground">
              {stageTitle}
            </span>
          ) : null}
          <span>{formatReflectionDate(reflection.timestamp || reflection.created_date)}</span>
        </div>

        <p className="mt-4 whitespace-pre-wrap font-heading text-lg leading-relaxed text-foreground">
          {reflection.content}
        </p>

        <div className="mt-6">
          <InsightPanel
            analysis={reflection.aiAnalysis}
            pending={pending}
            onRetry={generateInsight}
          />
        </div>
      </article>

      {user?.role === 'admin' ? (
        <div className="mt-6 flex justify-end">
          <Button variant="outline" size="sm" onClick={handleDelete} disabled={deleting}>
            <Trash2 className="mr-2 h-4 w-4" />
            {deleting ? 'Deleting…' : 'Delete entry'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}