import { stripHtml } from '@/lib/utils';

export type QuestionDisplayIssue = {
  quizId: string;
  quizTitle: string;
  quizSlug: string;
  questionId: string;
  questionNumber: number;
  excerpt: string;
  reasons: string[];
};

type AnswerInput = { text?: string | null; imageUrl?: string | null };

function excerptOf(text: string): string {
  const plain = stripHtml(text).replace(/\s+/g, ' ').trim();
  if (!plain) return '(empty)';
  return plain.length > 180 ? `${plain.slice(0, 177).trim()}…` : plain;
}

function braceBalance(formula: string): boolean {
  let depth = 0;
  for (const char of formula) {
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function environmentsMatch(formula: string): boolean {
  const begins = [...formula.matchAll(/\\begin\{([^}]+)\}/g)].map((match) => match[1]);
  const ends = [...formula.matchAll(/\\end\{([^}]+)\}/g)].map((match) => match[1]);
  if (begins.length !== ends.length) return false;
  return begins.every((name, index) => name === ends[index]);
}

async function katexError(formula: string, displayMode: boolean): Promise<string | null> {
  const source = formula.trim();
  if (!source) return 'empty formula';
  try {
    const katex = (await import('katex')).default;
    katex.renderToString(source, {
      throwOnError: true,
      displayMode,
      strict: 'ignore',
    });
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] : 'unreadable formula';
    return message.replace(/^KaTeX parse error:\s*/i, '').slice(0, 160);
  }
}

export async function inspectQuestionText(raw: string, answers: AnswerInput[] = []): Promise<string[]> {
  const reasons: string[] = [];
  const source = raw || '';
  const plain = stripHtml(source).replace(/\s+/g, ' ').trim();

  if (!plain || /^Question\s+\d+$/i.test(plain)) {
    reasons.push('Question text is empty or a placeholder');
  }
  if (/^(a:\d+:\{|s:\d+:|O:\d+:)/.test(source)) {
    reasons.push('Serialized PHP content, unreadable on screen');
  }
  if (/class=["']katex|mathml|<annotation/i.test(source)) {
    reasons.push('KaTeX HTML is already stored in the text, so the formula may appear twice');
  }
  if (/&amp;(amp|lt|gt|quot|#\d+);/i.test(source)) {
    reasons.push('Characters are encoded twice (&amp;lt; and similar)');
  }
  if (/\\\(|\\\[/.test(plain)) {
    reasons.push('Uses \\( \\) or \\[ \\] delimiters, so the formula stays as raw text');
  }
  if (/<img\b[^>]*>/i.test(source)) {
    const images = source.match(/<img\b[^>]*>/gi) || [];
    const broken = images.some((tag) => !/\ssrc\s*=\s*["'][^"']+["']/i.test(tag));
    if (broken) reasons.push('Image has no address');
  }

  const blockCount = (plain.match(/\$\$/g) || []).length;
  if (blockCount % 2 === 1) reasons.push('Unclosed $$ formula');
  const withoutBlocks = plain.replace(/\$\$[\s\S]*?\$\$/g, '');
  const inlineCount = (withoutBlocks.match(/(?<!\$)\$(?!\$)/g) || []).length;
  if (inlineCount % 2 === 1) reasons.push('Unclosed $ formula');

  const formulas: Array<{ formula: string; display: boolean }> = [];
  for (const match of plain.matchAll(/\$\$([\s\S]*?)\$\$/g)) {
    formulas.push({ formula: match[1], display: true });
  }
  for (const match of withoutBlocks.matchAll(/(?<!\$)\$(?!\$)([^$]+?)\$(?!\$)/g)) {
    formulas.push({ formula: match[1], display: false });
  }

  for (const item of formulas.slice(0, 12)) {
    if (!braceBalance(item.formula) || !environmentsMatch(item.formula)) {
      reasons.push('Unclosed LaTeX braces or environment');
      break;
    }
    const error = await katexError(item.formula, item.display);
    if (error) {
      reasons.push(`Unreadable formula: ${error}`);
      break;
    }
  }

  if (answers.length === 0) {
    reasons.push('No answers');
  } else {
    const emptyAnswers = answers.filter((answer) => {
      const text = stripHtml(answer.text || '').trim();
      return !text && !(answer.imageUrl || '').trim();
    });
    if (emptyAnswers.length === answers.length) {
      reasons.push('All answers are empty');
    }
    for (const answer of answers.slice(0, 6)) {
      const answerPlain = stripHtml(answer.text || '');
      for (const match of answerPlain.matchAll(/\$\$([\s\S]*?)\$\$|(?<!\$)\$(?!\$)([^$]+?)\$(?!\$)/g)) {
        const formula = (match[1] || match[2] || '').trim();
        if (!formula) continue;
        const error = await katexError(formula, Boolean(match[1]));
        if (error) {
          reasons.push(`Unreadable answer: ${error}`);
          break;
        }
      }
    }
  }

  return [...new Set(reasons)].slice(0, 4);
}

export async function collectQuestionDisplayIssues(
  quizzes: Array<{
    id: string;
    title: string;
    slug: string;
    questions: Array<{
      id: string;
      order?: number | null;
      text?: string | null;
      answers?: AnswerInput[];
    }>;
  }>
): Promise<QuestionDisplayIssue[]> {
  const issues: QuestionDisplayIssue[] = [];

  for (const quiz of quizzes) {
    const questions = [...(quiz.questions || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];
      const reasons = await inspectQuestionText(question.text || '', question.answers || []);
      if (reasons.length === 0) continue;
      issues.push({
        quizId: quiz.id,
        quizTitle: quiz.title,
        quizSlug: quiz.slug,
        questionId: question.id,
        questionNumber: index + 1,
        excerpt: excerptOf(question.text || ''),
        reasons,
      });
    }
  }

  return issues;
}

export async function explainDisplayIssuesWithAi(
  issues: QuestionDisplayIssue[]
): Promise<Record<string, string>> {
  const apiKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  if (!apiKey || issues.length === 0) return {};

  const base = (process.env.QUIZ_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const configured = (process.env.QUIZ_AI_MODEL || '').trim();
  const onGroq = base.includes('groq.com');
  const model =
    onGroq && (!configured || configured === 'gpt-4o-mini' || configured === 'llama-3.3-70b-versatile')
      ? 'openai/gpt-oss-120b'
      : configured || 'gpt-4o-mini';

  const sample = issues.slice(0, 25).map((issue) => ({
    id: issue.questionId,
    quiz: issue.quizTitle,
    n: issue.questionNumber,
    excerpt: issue.excerpt,
    flags: issue.reasons,
  }));

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 1200,
      messages: [
        {
          role: 'system',
          content:
            'You review math quiz questions already flagged by a display check. For each id, write one English sentence describing what the student would see broken. If the flag is a false positive, start the sentence with "OK —". Reply only with a JSON array [{"id":"...","note":"..."}].',
        },
        { role: 'user', content: JSON.stringify(sample) },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Quiz AI ${response.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '';
  const jsonStart = content.indexOf('[');
  const jsonEnd = content.lastIndexOf(']');
  if (jsonStart < 0 || jsonEnd < jsonStart) return {};
  const parsed = JSON.parse(content.slice(jsonStart, jsonEnd + 1)) as Array<{ id?: string; note?: string }>;
  const notes: Record<string, string> = {};
  for (const item of parsed) {
    if (item.id && item.note) notes[item.id] = String(item.note).replace(/\s+/g, ' ').trim();
  }
  return notes;
}
