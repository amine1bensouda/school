import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { invalidateLessonsCache } from '@/lib/lesson-service';
import { getLessonPack, listLessonPacks, planImport, readPackLesson, toEditorContent } from '@/lib/lesson-packs';

export const dynamic = 'force-dynamic';

/** GET /api/admin/lessons/import — packs disponibles */
export async function GET() {
  try {
    const packs = await listLessonPacks();
    return NextResponse.json(
      packs.map((pack) => ({
        id: pack.id,
        title: pack.title,
        courseSlug: pack.courseSlug,
        lessonCount: pack.lessons.length,
      }))
    );
  } catch (error) {
    console.error('GET /api/admin/lessons/import:', error);
    return NextResponse.json({ error: 'Failed to read lesson packs' }, { status: 500 });
  }
}

/**
 * POST /api/admin/lessons/import { packId, confirm }
 * Sans confirm: true, renvoie seulement l'aperçu. Tout ou rien à l'écriture.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const pack = typeof body?.packId === 'string' ? await getLessonPack(body.packId) : null;
    if (!pack) return NextResponse.json({ error: 'Lesson pack not found' }, { status: 404 });

    const course = await prisma.course.findUnique({
      where: { slug: pack.courseSlug },
      select: {
        title: true,
        status: true,
        modules: { select: { id: true, slug: true, title: true } },
      },
    });
    if (!course) {
      return NextResponse.json({ error: `Course "${pack.courseSlug}" not found` }, { status: 404 });
    }

    const existing = await prisma.lesson.findMany({
      where: { slug: { in: pack.lessons.map((lesson) => lesson.slug) } },
      select: { id: true, slug: true, moduleId: true },
    });
    const items = planImport(pack, course.modules, existing);
    const summary = { course: course.title, courseStatus: course.status, items };

    if (body.confirm !== true) return NextResponse.json({ ...summary, imported: false });

    if (items.some((item) => item.action === 'error')) {
      return NextResponse.json({ ...summary, imported: false, error: 'Fix the errors before importing' }, { status: 400 });
    }

    const rows = await Promise.all(
      items.flatMap((item, index) => {
        if (item.action !== 'create' || !item.moduleId) return [];
        const lesson = pack.lessons[index];
        const moduleId = item.moduleId;
        return [
          readPackLesson(pack, lesson).then((content) => ({
            moduleId,
            title: lesson.title,
            slug: lesson.slug,
            content: toEditorContent(content),
            order: lesson.order,
            pdfUrl: lesson.pdfUrl || null,
            metaTitle: lesson.metaTitle || null,
            metaDescription: lesson.metaDescription || null,
          })),
        ];
      })
    );
    if (rows.length > 0) {
      await prisma.lesson.createMany({ data: rows });
      invalidateLessonsCache();
    }
    return NextResponse.json({ ...summary, imported: true, created: rows.length });
  } catch (error) {
    console.error('POST /api/admin/lessons/import:', error);
    return NextResponse.json({ error: 'Import failed. No lessons were added.' }, { status: 500 });
  }
}
