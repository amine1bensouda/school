import { getLessonByIdOrSlug } from '@/lib/lesson-service';
import { prepareInteractiveLesson } from '@/lib/lesson-document';

export const dynamic = 'force-dynamic';

/**
 * Le script d'une leçon s'exécute dans une origine opaque ("sandbox" sans
 * allow-same-origin) : il ne peut lire ni les cookies ni la session admin,
 * même si cette URL est ouverte directement, et ne peut rien envoyer ailleurs.
 */
const LESSON_CSP = [
  'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'font-src data:',
  'img-src data: https:',
  'media-src data: blob:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const { id } = await Promise.resolve(params);
  const lesson = await getLessonByIdOrSlug(id);
  const html = lesson ? prepareInteractiveLesson(lesson.content, lesson.pdfUrl) : null;

  if (!html) {
    return new Response('Not found', {
      status: 404,
      headers: { 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': LESSON_CSP,
      'Cache-Control': 'public, max-age=60, s-maxage=300',
      'X-Robots-Tag': 'noindex',
    },
  });
}
