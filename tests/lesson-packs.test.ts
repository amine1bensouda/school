import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { prepareInteractiveLesson, prepareLessonDocument, rewriteWorksheetLinks } from '../src/lib/lesson-document';
import { getLessonPack, listLessonPacks, parsePack, planImport, readPackLesson, toEditorContent } from '../src/lib/lesson-packs';

const asEditor = toEditorContent;

const DOC = [
  '<!DOCTYPE html>',
  '<html><head><title>T</title><style>.a{color:red}</style></head><body>',
  '<h1>Hi</h1><a class="btn" href="g2-x.pdf" download>Print</a>',
  '<script>if(1<2&&3>2){document.title="ok"}</script></body></html>',
].join('\n');

test('interactive lesson keeps its script intact and adds the frame bridge', () => {
  const html = prepareInteractiveLesson(asEditor(DOC), '/w.pdf');
  assert.ok(html);
  assert.ok(html.includes('if(1<2&&3>2){document.title="ok"}'));
  assert.ok(html.includes("m.source='lesson-frame'"));
  assert.ok(html.includes('<base target="_top">'));
  assert.ok(html.includes('href="/w.pdf"'));
});

test('the page itself still never contains lesson scripts', () => {
  const doc = prepareLessonDocument(asEditor(DOC));
  assert.ok(doc);
  assert.equal(/<script/i.test(doc.html), false);
});

test('lessons without a script do not get a frame', () => {
  assert.equal(prepareInteractiveLesson('<p>Plain</p>'), null);
  assert.equal(prepareInteractiveLesson(DOC.replace(/<script>.*<\/script>/, '')), null);
});

test('worksheet links use the lesson PDF, or disappear without one', () => {
  const link = '<a class="btn" href="g2-x.pdf" download>Print</a>';
  assert.equal(
    rewriteWorksheetLinks(link, '/w.pdf'),
    '<a class="btn" href="/w.pdf" target="_blank" rel="noopener noreferrer">Print</a>'
  );
  assert.equal(rewriteWorksheetLinks(link, null), '');
  const absolute = '<a href="https://x.test/a.pdf">A</a><a href="/b.pdf">B</a>';
  assert.equal(rewriteWorksheetLinks(absolute, '/w.pdf'), absolute);
});

test('import plan never overwrites and reports unknown modules', () => {
  const lesson = { file: 'a.html', title: 'A', order: 1 };
  const pack = parsePack('p', {
    title: 'P',
    courseSlug: 'c',
    lessons: [
      { ...lesson, module: 'mod', slug: 'new' },
      { ...lesson, module: 'Mod title', slug: 'taken' },
      { ...lesson, module: 'nope', slug: 'lost' },
    ],
  });
  const plan = planImport(pack, [{ id: 'm1', slug: 'mod', title: 'Mod title' }], [{ id: 'l', slug: 'taken', moduleId: null }]);
  assert.deepEqual(plan.map((item) => item.action), ['create', 'skip', 'error']);
  assert.equal(plan[0].moduleId, 'm1');
});

test('pack ids and file names cannot leave the content folder', async () => {
  assert.equal(await getLessonPack('../../src'), null);
  assert.throws(() =>
    parsePack('p', { title: 'P', courseSlug: 'c', lessons: [{ file: '../x.html', module: 'm', title: 'A', slug: 'a', order: 1 }] })
  );
});

test('every bundled pack is valid and its lessons are readable', async () => {
  const packs = await listLessonPacks();
  assert.ok(packs.length > 0);
  for (const pack of packs) {
    for (const lesson of pack.lessons) {
      const html = await readPackLesson(pack, lesson);
      const stored = prepareLessonDocument(toEditorContent(html));
      assert.ok(stored, lesson.slug);
      // Le passage par le format de l'éditeur ne doit rien changer.
      const squash = (value: string) => value.replace(/\s+/g, '');
      assert.equal(squash(stored.html), squash(prepareLessonDocument(html)!.html), lesson.slug);
      if (lesson.pdfUrl) await access(`public${lesson.pdfUrl}`);
    }
  }
});
