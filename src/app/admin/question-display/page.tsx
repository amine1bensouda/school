import { prisma } from '@/lib/db';
import { PUBLISHED_QUIZ_WHERE } from '@/lib/quiz-filters';
import { collectQuestionDisplayIssues } from '@/lib/question-display-issues';
import QuestionDisplayReview from '@/components/Admin/QuestionDisplayReview';

export const dynamic = 'force-dynamic';

export default async function QuestionDisplayPage() {
  const quizzes = await prisma.quiz.findMany({
    where: PUBLISHED_QUIZ_WHERE,
    select: {
      id: true,
      title: true,
      slug: true,
      questions: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          order: true,
          text: true,
          answers: {
            select: { text: true, imageUrl: true },
          },
        },
      },
    },
    orderBy: { title: 'asc' },
  });

  const issues = await collectQuestionDisplayIssues(quizzes);
  const quizCount = new Set(issues.map((issue) => issue.quizId)).size;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
          Display issues
        </h1>
        <p className="text-gray-600">
          {issues.length === 0
            ? 'No broken questions found in published quizzes.'
            : `${issues.length} question${issues.length > 1 ? 's' : ''} in ${quizCount} quiz${quizCount > 1 ? 'zes' : ''}. The check renders LaTeX the same way as the public page. The AI button comments on the first 25.`}
        </p>
      </div>
      {issues.length > 0 && <QuestionDisplayReview issues={issues} />}
    </div>
  );
}
