import { createHash } from 'crypto';
import { cache } from 'react';
import { prisma } from '@/lib/db';
import { stripHtml } from '@/lib/utils';

const MAX_QUESTIONS = 40;
const MAX_STEM = 280;

function cleanStem(raw: string): string {
  return stripHtml(raw || '')
    .replace(/\$+/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function quizQuestionStems(
  questions: Array<{ texte_question?: string; title?: { rendered?: string } }> | undefined
): string {
  return (questions || [])
    .map((q) => cleanStem(q.texte_question || q.title?.rendered || ''))
    .filter((t) => t.length > 12 && !/^Question\s+\d+$/i.test(t))
    .slice(0, MAX_QUESTIONS)
    .map((t) => (t.length > MAX_STEM ? `${t.slice(0, MAX_STEM - 1).trim()}…` : t))
    .join('\n');
}

function resolveModel(base: string, configured: string): string {
  const onGroq = base.includes('groq.com');
  const retiredGroq = configured === 'llama-3.3-70b-versatile' || configured === 'llama-3.1-8b-instant';
  if (onGroq && (!configured || configured === 'gpt-4o-mini' || retiredGroq)) {
    return 'openai/gpt-oss-120b';
  }
  return configured || 'gpt-4o-mini';
}

function contentHash(title: string, stems: string): string {
  return createHash('sha256').update(`${title}\n${stems}`).digest('hex').slice(0, 32);
}

function tidyModelText(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim();
  text = text.replace(/^["“]|["”]$/g, '').trim();
  if (text.length > 1100) {
    const cut = text.slice(0, 1100);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    text = (end > 400 ? cut.slice(0, end + 1) : cut).trim();
  }
  return text;
}

async function askQuizModel(title: string, stems: string): Promise<string> {
  const apiKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  if (!apiKey || !stems.trim()) return '';

  const base = (process.env.QUIZ_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const configured = (process.env.QUIZ_AI_MODEL || '').trim();
  const model = resolveModel(base, configured);
  const numbered = stems
    .split('\n')
    .map((line, i) => `${i + 1}. ${line}`)
    .join('\n');

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 700,
      messages: [
        {
          role: 'system',
          content:
            'You describe one math practice quiz from its questions only. Write 2 or 3 sentences of plain English that could only fit THIS quiz: name the actual skills, quantities, and problem types you see. Do not invent topics that are absent. Do not quote formulas or copy question text. Do not reveal answers, choices, or the correct option. Do not mention a website, a study tip, or a generic call to action. No title, no markdown, no bullet list.',
        },
        {
          role: 'user',
          content: `Quiz title: ${title}\n\nQuestions:\n${numbered}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Quiz AI ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = tidyModelText(data.choices?.[0]?.message?.content || '');
  if (text.length < 80) return '';
  if (/as an ai|i cannot|i'm unable/i.test(text)) return '';
  return text;
}

/**
 * Paragraphe unique du quiz. Réutilise le texte déjà enregistré tant que
 * les questions ne changent pas. Un seul appel IA par requête Next.
 */
export const ensureQuizAbout = cache(async function ensureQuizAbout(
  prismaId: string,
  title: string,
  stems: string,
  storedAbout: string,
  storedHash: string
): Promise<string> {
  const hash = contentHash(title, stems);
  if (storedAbout && storedHash === hash) return storedAbout;
  if (!prismaId || !stems.trim()) return '';
  if (!(process.env.QUIZ_AI_API_KEY || '').trim()) return '';
  if (process.env.NEXT_PHASE === 'phase-production-build') return storedAbout || '';

  try {
    const text = await askQuizModel(title, stems);
    if (!text) return storedAbout || '';
    try {
      await prisma.quiz.update({
        where: { id: prismaId },
        data: { aiAbout: text, aiAboutHash: hash },
      });
    } catch (saveError) {
      console.error('Quiz AI summary save failed:', saveError);
    }
    return text;
  } catch (error) {
    console.error('Quiz AI summary failed:', error);
    return storedAbout || '';
  }
});
