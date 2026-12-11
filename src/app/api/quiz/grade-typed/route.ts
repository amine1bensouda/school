import { NextRequest, NextResponse } from 'next/server';
import { gradeTypedAnswers, type TypedGradeItem } from '@/lib/grade-typed-answers';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { items?: TypedGradeItem[] } | null;
  const items = Array.isArray(body?.items) ? body!.items.slice(0, 40) : [];
  const clean = items
    .filter((item) => item && typeof item.id === 'string')
    .map((item) => ({
      id: String(item.id),
      question: String(item.question || ''),
      expected: String(item.expected || ''),
      student: String(item.student || ''),
    }));

  try {
    const grades = await gradeTypedAnswers(clean);
    return NextResponse.json({ grades });
  } catch (error) {
    console.error('Typed answer grading failed:', error);
    return NextResponse.json({ grades: {} });
  }
}
