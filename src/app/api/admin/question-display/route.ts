import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import {
  explainDisplayIssuesWithAi,
  type QuestionDisplayIssue,
} from '@/lib/question-display-issues';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(process.env.QUIZ_AI_API_KEY || '').trim()) {
    return NextResponse.json(
      { error: 'QUIZ_AI_API_KEY is missing on the server' },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => null)) as { issues?: QuestionDisplayIssue[] } | null;
  const issues = Array.isArray(body?.issues) ? body!.issues.slice(0, 25) : [];
  if (issues.length === 0) {
    return NextResponse.json({ notes: {} });
  }

  try {
    const notes = await explainDisplayIssuesWithAi(issues);
    return NextResponse.json({ notes });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI review failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
