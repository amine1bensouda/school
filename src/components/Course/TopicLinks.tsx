import Link from 'next/link';
import { buildModuleSeo, moduleTopicSlugs, topicPath } from '@/lib/quiz-seo';

interface TopicLinksProps {
  courseTitle: string;
  courseSlug: string;
  modules: Array<{ title: string; quizzes: unknown[]; lessons: unknown[] }>;
  /** Module à ne pas lister (page en cours) */
  exclude?: string;
  heading?: string;
}

/** Liens vers la page de chaque module : c'est par là que Google les découvre. */
export default function TopicLinks({
  courseTitle,
  courseSlug,
  modules,
  exclude,
  heading = 'All topics in this course',
}: TopicLinksProps) {
  const slugs = moduleTopicSlugs(modules);
  const links = modules.flatMap((module, index) => {
    const quizCount = module.quizzes.length;
    const lessonCount = module.lessons.length;
    if (slugs[index] === exclude || quizCount + lessonCount === 0) return [];
    const label = buildModuleSeo({
      title: module.title,
      courseTitle,
      courseSlug,
      quizCount,
      questionCount: 0,
      lessonCount,
    }).heading;
    return [{ href: topicPath(courseSlug, slugs[index]), label }];
  });
  if (links.length === 0) return null;

  return (
    <section className="container mx-auto max-w-5xl px-4 py-10">
      <h2 className="mb-4 text-xl font-bold text-gray-900 sm:text-2xl">{heading}</h2>
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-indigo-700 underline-offset-2 hover:underline">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
