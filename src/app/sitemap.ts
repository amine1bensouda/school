import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/constants';
import { getPublishedCoursesSummaryData, getAllPublishedPagesData, getPublishedQuizListData } from '@/lib/cache';
import { topicPath } from '@/lib/quiz-seo';
import { getAllBlogPostsFromDB } from '@/lib/blog-data';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function safeSection<T>(
  label: string,
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    console.error(`Sitemap section "${label}" failed:`, error);
    return fallback;
  }
}

/**
 * Sitemap résilient : chaque section est isolée.
 * Une panne DB partielle ne doit jamais renvoyer HTTP 500 (Google perdrait le crawl).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL;
  const currentDate = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/about-us`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contact-us`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/additional-resources`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/quiz`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/k12`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/cookie-policy`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/editorial-policy`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/methodology`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms-of-service`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  const blogPosts = await safeSection('blogs', () => getAllBlogPostsFromDB(), []);
  if (blogPosts.length > 0) {
    staticPages.push({
      url: `${baseUrl}/blogs`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  const courses = await safeSection('courses', () => getPublishedCoursesSummaryData(), []);
  const publishedCourses = courses.filter(
    (course) => course.totalQuizzes > 0 || course.lessons.length > 0
  );
  const coursePages: MetadataRoute.Sitemap = publishedCourses.map((course) => ({
    url: `${baseUrl}/quiz/course/${encodeURIComponent(course.slug)}`,
    lastModified: currentDate,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const topicPages: MetadataRoute.Sitemap = courses.flatMap((course) =>
    course.topics.map((topic) => ({
      url: `${baseUrl}${topicPath(course.slug, topic.slug)}`,
      lastModified: currentDate,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))
  );

  const seenLessonSlugs = new Set<string>();
  const lessonPages: MetadataRoute.Sitemap = courses.flatMap((course) =>
    course.lessons.flatMap((lesson) => {
      if (!lesson.slug || seenLessonSlugs.has(lesson.slug)) return [];
      seenLessonSlugs.add(lesson.slug);
      return [{
        url: `${baseUrl}/quiz/lesson/${encodeURIComponent(lesson.slug)}`,
        lastModified: currentDate,
        changeFrequency: 'monthly' as const,
        priority: 0.7,
      }];
    })
  );

  const quizzes = await safeSection('quizzes', () => getPublishedQuizListData(), []);
  const seenQuizSlugs = new Set<string>();
  const quizPages: MetadataRoute.Sitemap = quizzes.flatMap((quiz) => {
    if (!quiz.slug || seenQuizSlugs.has(quiz.slug)) return [];
    seenQuizSlugs.add(quiz.slug);
    return [{
      url: `${baseUrl}/quiz/${encodeURIComponent(quiz.slug)}`,
      lastModified: quiz.updatedAt ? new Date(quiz.updatedAt) : currentDate,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }];
  });

  const blogPages: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${baseUrl}/blogs/${encodeURIComponent(post.slug)}`,
    lastModified: post.date ? new Date(post.date) : currentDate,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const pages = await safeSection('custom-pages', () => getAllPublishedPagesData(), []);
  const customPages: MetadataRoute.Sitemap = pages
    .filter((p) => !p.noIndex)
    .map((p) => ({
      url: `${baseUrl}/pages/${encodeURIComponent(p.slug)}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : currentDate,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));

  return [
    ...staticPages,
    ...coursePages,
    ...topicPages,
    ...quizPages,
    ...lessonPages,
    ...blogPages,
    ...customPages,
  ];
}
