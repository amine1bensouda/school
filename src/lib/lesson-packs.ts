import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Packs de leçons versionnés dans content/lessons/<pack>/ :
 *   pack.json  — cours, modules et métadonnées
 *   *.html     — contenu de chaque leçon
 */
export type PackLesson = {
  file: string;
  /** Slug ou titre exact d'un module existant du cours. */
  module: string;
  title: string;
  slug: string;
  order: number;
  metaTitle?: string;
  metaDescription?: string;
  pdfUrl?: string;
};

export type LessonPack = {
  id: string;
  title: string;
  courseSlug: string;
  lessons: PackLesson[];
};

const PACK_ID = /^[a-z0-9-]+$/;
const FILE_NAME = /^[a-z0-9-]+\.html$/;
const PACKS_DIR = path.join(process.cwd(), 'content', 'lessons');

export function parsePack(id: string, raw: unknown): LessonPack {
  const data = raw as Partial<LessonPack> | null;
  if (!data || typeof data.title !== 'string' || typeof data.courseSlug !== 'string' || !Array.isArray(data.lessons)) {
    throw new Error(`Pack "${id}": title, courseSlug and lessons are required`);
  }
  const seen = new Set<string>();
  for (const lesson of data.lessons) {
    const name = lesson?.slug || '(no slug)';
    if (!lesson?.title || !lesson.module || !PACK_ID.test(lesson.slug || '')) {
      throw new Error(`Pack "${id}": lesson ${name} needs a title, a module and a valid slug`);
    }
    if (!FILE_NAME.test(lesson.file || '')) throw new Error(`Pack "${id}": invalid file for ${name}`);
    if (!Number.isInteger(lesson.order) || lesson.order < 0) throw new Error(`Pack "${id}": invalid order for ${name}`);
    // Les URLs publiques n'utilisent que le slug : il doit être unique.
    if (seen.has(lesson.slug)) throw new Error(`Pack "${id}": duplicate slug ${name}`);
    seen.add(lesson.slug);
  }
  return { id, title: data.title, courseSlug: data.courseSlug, lessons: data.lessons };
}

export async function getLessonPack(id: string): Promise<LessonPack | null> {
  if (!PACK_ID.test(id)) return null;
  let raw: string;
  try {
    raw = await readFile(path.join(PACKS_DIR, id, 'pack.json'), 'utf8');
  } catch {
    return null;
  }
  return parsePack(id, JSON.parse(raw));
}

export async function listLessonPacks(): Promise<LessonPack[]> {
  const entries = await readdir(PACKS_DIR, { withFileTypes: true }).catch(() => []);
  const packs = await Promise.all(
    entries.filter((entry) => entry.isDirectory()).map((entry) => getLessonPack(entry.name))
  );
  return packs
    .filter((pack): pack is LessonPack => pack !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Même format qu'une leçon collée dans l'éditeur (texte échappé, un <p> par
 * ligne) : sans ça, l'éditeur supprimerait la mise en page à la première
 * modification.
 */
export function toEditorContent(html: string): string {
  return html
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
    .join('');
}

export async function readPackLesson(pack: LessonPack, lesson: PackLesson): Promise<string> {
  const html = await readFile(path.join(PACKS_DIR, pack.id, lesson.file), 'utf8');
  if (!html.trim()) throw new Error(`Pack "${pack.id}": ${lesson.file} is empty`);
  return html;
}

type ModuleRef = { id: string; slug: string; title: string };
type ExistingLesson = { id: string; slug: string; moduleId: string | null };

export type ImportItem = {
  title: string;
  slug: string;
  module: string;
  action: 'create' | 'skip' | 'error';
  reason?: string;
  moduleId?: string;
};

/** Décide quoi faire de chaque leçon, sans jamais écraser une leçon existante. */
export function planImport(pack: LessonPack, modules: ModuleRef[], existing: ExistingLesson[]): ImportItem[] {
  return pack.lessons.map((lesson) => {
    const base = { title: lesson.title, slug: lesson.slug, module: lesson.module };
    const target = modules.find((m) => m.slug === lesson.module) ?? modules.find((m) => m.title === lesson.module);
    if (!target) return { ...base, action: 'error' as const, reason: 'Module not found in this course' };
    if (existing.some((item) => item.slug === lesson.slug)) {
      return { ...base, action: 'skip' as const, reason: 'A lesson already uses this web address' };
    }
    return { ...base, action: 'create' as const, moduleId: target.id };
  });
}
