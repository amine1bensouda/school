export type TypedGradeItem = {
  id: string;
  question: string;
  expected: string;
  student: string;
};

function clip(value: string, max = 1200): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max) : text;
}

function resolveModel(base: string, configured: string): string {
  const onGroq = base.includes('groq.com');
  const retired = configured === 'llama-3.3-70b-versatile' || configured === 'llama-3.1-8b-instant';
  if (onGroq && (!configured || configured === 'gpt-4o-mini' || retired)) {
    return 'openai/gpt-oss-120b';
  }
  return configured || 'gpt-4o-mini';
}

/** Oui ou non, uniquement pour une réponse tapée. Les QCM ne passent pas ici. */
export async function gradeTypedAnswers(items: TypedGradeItem[]): Promise<Record<string, boolean>> {
  const apiKey = (process.env.QUIZ_AI_API_KEY || '').trim();
  const pending = items
    .filter((item) => item.student.trim() && item.expected.trim())
    .slice(0, 40);
  const grades: Record<string, boolean> = {};
  for (const item of items) {
    if (!item.student.trim()) grades[item.id] = false;
  }
  if (!apiKey || pending.length === 0) return grades;

  const base = (process.env.QUIZ_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = resolveModel(base, (process.env.QUIZ_AI_MODEL || '').trim());
  const payload = pending.map((item) => ({
    id: item.id,
    question: clip(item.question),
    expected: clip(item.expected),
    student: clip(item.student, 400),
  }));

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 800,
      messages: [
        {
          role: 'system',
          content:
            'You grade typed math answers. For each item answer only yes or no: correct is true when the student value is the same as the expected value, including equivalent forms (1/2 and 0.5, 2 and 2.0, latex and plain text). correct is false when the value is different, incomplete, or blank. Do not grade multiple choice. Reply with JSON only: [{"id":"...","correct":true}].',
        },
        { role: 'user', content: JSON.stringify(payload) },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Quiz AI ${response.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '';
  const start = content.indexOf('[');
  const end = content.lastIndexOf(']');
  if (start < 0 || end < start) return grades;
  const parsed = JSON.parse(content.slice(start, end + 1)) as Array<{ id?: string; correct?: boolean | string }>;
  for (const row of parsed) {
    if (!row.id) continue;
    const value = row.correct;
    grades[row.id] = value === true || value === 'true' || value === 'yes';
  }
  return grades;
}
