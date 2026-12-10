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

const ABOUT_VERSION = 'v2-human-long';

function contentHash(title: string, stems: string): string {
  return createHash('sha256').update(`${ABOUT_VERSION}\n${title}\n${stems}`).digest('hex').slice(0, 32);
}

function tidyModelText(raw: string): string {
  let text = raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  text = text.replace(/^["“]|["”]$/g, '').trim();
  text = text.replace(/\s*[—–]\s*/g, ', ');
  text = text.replace(/,\s*,/g, ', ');
  text = text.replace(/,\s*([.!?])/g, '$1');
  if (text.length > 2200) {
    const cut = text.slice(0, 2200);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    text = (end > 700 ? cut.slice(0, end + 1) : cut).trim();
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
      temperature: 0.7,
      max_tokens: 1400,
      messages: [
        {
          role: 'system',
          content:
            'You just looked through one math practice quiz and you are telling a student, in your own words, what is actually in it. Write three short paragraphs, about 170 to 230 words. Use only the questions you were given. Name the real skills, the kinds of numbers, and two or three situations from those questions, without copying a full question and without giving away any answer. Sound like a person who writes by hand: short and long sentences mixed, plain words, no lecture voice. Never use an em dash or an en dash. Use commas and periods instead. Do not use a hyphen to set off a side comment. Do not start with "This quiz" more than once. Avoid "delve", "robust", "comprehensive", "it is worth noting", "not only", "in conclusion", and "overall". No title, no markdown, no bullet list, no website name, no study tips.',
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
  if (text.length < 500) return '';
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
