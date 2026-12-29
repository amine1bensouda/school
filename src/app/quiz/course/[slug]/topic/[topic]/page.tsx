import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import QuizCard from '@/components/Quiz/QuizCard';
import TopicLinks from '@/components/Course/TopicLinks';
import BreadcrumbSchema from '@/components/SEO/BreadcrumbSchema';
import SafeHtmlRenderer from '@/components/Common/SafeHtmlRenderer';
import { SITE_URL } from '@/lib/constants';
import { getCourseBySlug } from '@/lib/course-service';
import { buildModuleSeo, moduleTopicSlugs, seoCourseName, topicPath } from '@/lib/quiz-seo';
import { stripHtml } from '@/lib/utils';

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string; topic: string }> | { slug: string; topic: string };
}

const loadTopic = cache(async (slug: string, topic: string) => {
  const course = await getCourseBySlug(slug);
  if (!course) return null;
  const index = moduleTopicSlugs(course.modules).indexOf(topic);
  const module_ = course.modules[index];
  if (!module_ || module_.quizzes.length + module_.lessons.length === 0) return null;

  const seo = buildModuleSeo({
    title: module_.title,
    courseTitle: course.title,
    courseSlug: course.slug,
    quizCount: module_.quizzes.length,
    questionCount: module_.quizzes.reduce((sum, quiz) => sum + (quiz.acf?.nombre_questions || 0), 0),
    lessonCount: module_.lessons.length,
  });
  return { course, module: module_, seo };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, topic } = await Promise.resolve(params);
  const data = await loadTopic(slug, topic);
  if (!data) return { title: 'Topic Not Found', robots: { index: false, follow: false } };

  const { title, description } = data.seo;
  const canonical = topicPath(data.course.slug, topic);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, type: 'article', url: `${SITE_URL}${canonical}` },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CourseTopicPage({ params }: PageProps) {
  const { slug, topic } = await Promise.resolve(params);
  const data = await loadTopic(slug, topic);
  if (!data) notFound();

  const { course, module: current, seo } = data;
  let requested = slug;
  try {
    requested = decodeURIComponent(slug);
  } catch {
    // Le slug est déjà lisible.
  }
  if (requested !== course.slug) permanentRedirect(topicPath(course.slug, topic));

  const courseName = seoCourseName(course.title, course.slug);
  const courseHref = `/quiz/course/${encodeURIComponent(course.slug)}`;
  const intro = stripHtml(current.description || '').trim();

  return (
    <div className="min-h-screen bg-slate-50">
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: courseName, url: `${SITE_URL}${courseHref}` },
          { name: seo.heading, url: `${SITE_URL}${topicPath(course.slug, topic)}` },
        ]}
      />
      <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-600">
          <Link href="/" className="hover:text-indigo-700">Home</Link>
          <span className="mx-1.5" aria-hidden>/</span>
          <Link href={courseHref} className="hover:text-indigo-700">{courseName}</Link>
        </nav>

        <header className="mb-10">
          <h1 className="text-3xl font-bold leading-tight text-gray-900 md:text-4xl">{seo.heading}</h1>
          <div className="mt-3 max-w-3xl text-lg leading-relaxed text-gray-700">
            {intro ? <SafeHtmlRenderer html={current.description || ''} /> : <p>{seo.description}</p>}
          </div>
        </header>

        {current.lessons.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-4 text-2xl font-bold text-gray-900">
              {current.quizzes.length > 0 ? 'Learn it first' : 'Lessons'}
            </h2>
            <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
              {current.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={`/quiz/lesson/${encodeURIComponent(lesson.slug)}`}
                    className="block px-5 py-4 font-medium text-gray-900 hover:bg-indigo-50"
                  >
                    {stripHtml(lesson.title).split('|')[0].trim()}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {current.quizzes.length > 0 && (
          <section>
            <h2 className="mb-4 text-2xl font-bold text-gray-900">Practice quizzes</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {current.quizzes.map((quiz, index) => (
                <QuizCard key={quiz.prismaId ?? quiz.id} quiz={quiz} index={Math.min(index, 6)} />
              ))}
            </div>
          </section>
        )}
      </div>
      <TopicLinks
        courseTitle={course.title}
        courseSlug={course.slug}
        modules={course.modules}
        exclude={topic}
        heading={`More ${courseName} topics`}
      />
    </div>
  );
}
