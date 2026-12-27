import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const MAX_CONTENT = 2000;

function buildPrompt(content: string, stageTitle: string) {
  return [
    'You are a warm, grounded reflection companion inside Rebridge, a private journaling space for people navigating a reconnection with someone — an ex-partner, a family member, or a friend.',
    stageTitle ? `They are currently at the stage: "${stageTitle}".` : '',
    'Read the reflection below and reply in two or three short sentences, under 60 words, addressed directly to the writer as "you".',
    'Cover, in plain warm language: the emotional tone you notice, how clear and comfortable their boundaries sound, and one small concrete next step that respects their pace — including the option to pause.',
    'Never diagnose, never use clinical or therapy jargon, never advise them on the other person, no lists, no headings, no emoji, no quotation marks around the reply.',
    'If the reflection suggests self-harm, abuse, or immediate danger, ignore the above and instead gently encourage them to contact someone they trust or their local emergency services right now.',
    '',
    'Reflection:',
    '"""',
    content,
    '"""',
  ]
    .filter(Boolean)
    .join('\n');
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));
    const reflectionId =
      typeof body.reflectionId === 'string' ? body.reflectionId.trim() : '';
    const stageTitle =
      typeof body.stageTitle === 'string' ? body.stageTitle.trim().slice(0, 120) : '';
    let content = typeof body.content === 'string' ? body.content.trim() : '';

    const base44 = createClientFromRequest(req);

    let record = null;
    if (reflectionId) {
      record = await base44.asServiceRole.entities.reflections
        .get(reflectionId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!record) {
        return Response.json({ error: 'Reflection not found' }, { status: 404 });
      }
      if (record.aiAnalysis) {
        return Response.json({ analysis: record.aiAnalysis, cached: true });
      }
      if (!content) content = (record.content || '').trim();
    }

    if (!content) {
      return Response.json({ error: 'content is required' }, { status: 400 });
    }
    if (content.length > MAX_CONTENT) {
      return Response.json(
        { error: `Keep a reflection under ${MAX_CONTENT} characters` },
        { status: 400 }
      );
    }

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: buildPrompt(content, stageTitle),
    });
    const analysis = typeof result === 'string' ? result.trim() : '';

    if (!analysis) {
      return Response.json({ error: 'No insight generated' }, { status: 502 });
    }

    if (reflectionId) {
      await base44.asServiceRole.entities.reflections.update(reflectionId, {
        aiAnalysis: analysis,
      });
    }

    return Response.json({ analysis });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}