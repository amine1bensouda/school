import type { Metadata } from 'next';
import TopicLinks from '@/components/Course/TopicLinks';
import { seoCourseName } from '@/lib/quiz-seo';
import { notFound, permanentRedirect } from 'next/navigation';
import CourseSchema from '@/components/SEO/CourseSchema';
import CourseLanding from '@/components/Course/CourseLanding';
import LessonDocumentView from '@/components/Lesson/LessonDocument';
import { getCourseBySlug, getPublishedCoursesSummary } from '@/lib/course-service';
import { courseGuideKey, getCourseGuide } from '@/lib/course-guides';
import { SITE_NAME, SITE_URL } from '@/lib/constants';
import { lessonDisplayTitle, stripHtml } from '@/lib/utils';
import { prepareExplanationContent } from '@/lib/lesson-document';
import { resolveSeoDescription, resolveSeoTitle } from '@/lib/seo-meta';

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

/** Le bouton Start des pages HTML pointe encore vers l'ancien slug QBank. */
function rewriteLandingCourseLinks(html: string, courseSlug: string): string {
  const stem = courseGuideKey(courseSlug);
  const coursePath = `/quiz/course/${encodeURIComponent(courseSlug)}`;

  return html.replace(
    /\/quiz\/course\/([^"'/?#\s]+)(\/practice|\/lesson\/[^"'/?#\s]+)?/gi,
    (full, rawSlug: string, rest: string | undefined) => {
      let linkedSlug = rawSlug;
      try {
        linkedSlug = decodeURIComponent(rawSlug);
      } catch {
        // Le slug est déjà lisible.
      }
      if (courseGuideKey(linkedSlug) !== stem) return full;
      if (!rest) return `${coursePath}/practice`;
      return `${coursePath}${rest}`;
    }
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await Promise.resolve(params);
  const course = await getCourseBySlug(slug);

  if (!course) {
    return {
      title: 'Course Not Found',
      robots: { index: false, follow: false },
    };
  }

  const guide = getCourseGuide(course.slug);
  const courseName = seoCourseName(course.title, course.slug);
  const courseHasQuizzes = course.modules.some((module) => module.quizzes.length > 0);
  const title = resolveSeoTitle(
    course.metaTitle,
    courseHasQuizzes
      ? `Free ${courseName} Practice Questions & Tests`
      : `Free ${courseName} Lessons & Worksheets`
  );
  const description =
    resolveSeoDescription(
      course.metaDescription,
      guide?.summary,
      course.description,
      courseHasQuizzes
        ? `Free ${courseName} practice: topic quizzes, timed mini exams and full practice tests. Study online and check your answers as you go.`
        : `Free ${courseName} lessons with pictures, practice questions and printable worksheets. Clear, short lessons for kids, parents and teachers.`
    ) || `${courseName} practice on ${SITE_NAME}.`;
  const canonical = `/quiz/course/${encodeURIComponent(course.slug)}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      type: 'article',
      url: `${SITE_URL}${canonical}`,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function CoursePage({ params }: PageProps) {
  const { slug } = await Promise.resolve(params);
  const course = await getCourseBySlug(slug);

  if (!course) {
    notFound();
  }

  if (slug !== course.slug) {
    permanentRedirect(`/quiz/course/${encodeURIComponent(course.slug)}/practice`);
  }

  const customLanding = prepareExplanationContent(course.landingHtml || '');
  if (customLanding && (customLanding.html.trim() || customLanding.css.trim())) {
    return (
      <>
        <CourseSchema
          slug={course.slug}
          title={course.title}
          description={course.description}
          moduleCount={course.modules.length}
          totalQuizzes={course.modules.reduce((sum, module) => sum + module.quizzes.length, 0)}
        />
        <LessonDocumentView
          html={rewriteLandingCourseLinks(customLanding.html, course.slug)}
          css={customLanding.css}
        />
        <TopicLinks courseTitle={course.title} courseSlug={course.slug} modules={course.modules} />
      </>
    );
  }

  const guide = getCourseGuide(course.slug);
  const studyLessons = course.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      id: lesson.id,
      title: lessonDisplayTitle(lesson.title),
      href: `/quiz/lesson/${encodeURIComponent(lesson.slug)}`,
    }))
  );
  const totalQuizzes = course.modules.reduce((sum, module) => sum + module.quizzes.length, 0);
  const isFullExam = (title: string) => /full practice exam|full exam|full-length|simulation exam/i.test(title);
  const isMiniExam = (title: string) => /mini[-\s]?exam|timed mini/i.test(title);
  const stats = {
    quizzes: totalQuizzes,
    questions: course.modules.reduce(
      (sum, module) => sum + module.quizzes.reduce((quizSum, quiz) => quizSum + (quiz.acf?.nombre_questions || 0), 0),
      0
    ),
    fullExams: course.modules.filter((module) => isFullExam(module.title)).reduce((sum, module) => sum + module.quizzes.length, 0),
    miniExams: course.modules.filter((module) => isMiniExam(module.title)).reduce((sum, module) => sum + module.quizzes.length, 0),
  };

  let related: { title: string; slug: string; moduleCount: number; totalQuizzes: number }[] = [];
  try {
    const courses = await getPublishedCoursesSummary();
    related = courses
      .filter((item) => item.slug !== course.slug && item.totalQuizzes > 0)
      .map((item) => ({
        title: item.title,
        slug: item.slug,
        moduleCount: item.moduleCount,
        totalQuizzes: item.totalQuizzes,
      }));
  } catch {
    related = [];
  }

  return (
    <>
      <CourseSchema
        slug={course.slug}
        title={course.title}
        description={course.description}
        moduleCount={course.modules.length}
        totalQuizzes={totalQuizzes}
      />
      <CourseLanding
        courseTitle={course.title}
        courseSlug={course.slug}
        description={course.description}
        guide={guide}
        lessons={studyLessons}
        related={related}
        stats={stats}
      />
      <TopicLinks courseTitle={course.title} courseSlug={course.slug} modules={course.modules} />
    </>
  );
}
