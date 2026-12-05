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
          Questions mal affichées
        </h1>
        <p className="text-gray-600">
          {issues.length === 0
            ? 'Aucune question cassée détectée sur les quiz publiés.'
            : `${issues.length} question${issues.length > 1 ? 's' : ''} dans ${quizCount} quiz. Le contrôle relit le LaTeX comme la page publique. Le bouton IA commente les 25 premières.`}
        </p>
      </div>
      {issues.length > 0 && <QuestionDisplayReview issues={issues} />}
    </div>
  );
}
