import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModuleSeo, buildQuizSeo, moduleTopicSlugs, seoCourseName } from '../src/lib/quiz-seo';

const quiz = (courseTitle: string, moduleTitle: string, title: string, slug = 'x') =>
  buildQuizSeo({ courseTitle, courseSlug: '', moduleTitle, title, slug, questionCount: 12, durationMinutes: 0 })!;

test('course names are cleaned from the titles stored in the admin', () => {
  assert.equal(seoCourseName('AP Calculus AB Couse', 'AP-Calculus-AB-course'), 'AP Calculus AB');
  assert.equal(seoCourseName('PSAT 8/9 Math Course', 'PSAT-8-9-Math-course'), 'PSAT 8/9 Math');
  assert.equal(seoCourseName('PSAT/NMSQT Math Course', 'PSAT-NMSQT-Course'), 'PSAT/NMSQT Math');
  assert.equal(seoCourseName('GRADE 1', 'grade-1'), 'Grade 1 Math');
});

test('the same quiz name in different courses gets different text', () => {
  const all = ['AP Calculus AB', 'AP Calculus BC', 'AP Precalculus', 'AP Statistics'].map((course) =>
    quiz(course, 'Free Response Questions', 'Quiz 35')
  );
  assert.equal(new Set(all.map((item) => item.title)).size, 4);
  assert.equal(new Set(all.map((item) => item.description)).size, 4);
});

test('titles and descriptions fit in Google results without being cut', () => {
  for (const course of ['PSAT/NMSQT Math Course', 'AP Precalculus QBank', 'ACT Math Qbank']) {
    for (const [module, title] of [
      ['Heart of Algebra', 'Order of Operations / LCM / GCF / Fractions 1'],
      ['Fractions & Rational Expressions', 'Intermediate Quiz 2'],
      ['Timed Mini Exams', 'Mini Exam 10'],
      ['Full Practice Exam 12', 'Section II Part B'],
    ]) {
      const seo = quiz(course, module, title);
      assert.ok(seo.title.length <= 60, seo.title);
      assert.ok(seo.description.length <= 158 && !seo.description.endsWith('…'), seo.description);
    }
  }
});

test('a quiz without a number uses the one in its address', () => {
  const module = 'Trigonometric and Polar Functions';
  const title = 'Trigonometric and polar functions practice';
  assert.notEqual(quiz('AP Precalculus', module, title, 'trig-1').title, quiz('AP Precalculus', module, title, 'trig-2').title);
});

test('no SEO is invented when the course is unknown', () => {
  assert.equal(buildQuizSeo({ title: 'Quiz 1', moduleTitle: 'Lines' }), null);
});

test('module addresses are unique even with repeated titles', () => {
  assert.deepEqual(moduleTopicSlugs([{ title: 'Full Practice Exam 2' }, { title: 'Full Practice Exam 2' }, { title: 'Lines' }]), [
    'full-practice-exam-2',
    'full-practice-exam-2-2',
    'lines',
  ]);
});

test('K-12 modules are described by their lessons', () => {
  const seo = buildModuleSeo({ title: 'Fractions', courseTitle: 'Grade 3', courseSlug: 'grade-3-math', quizCount: 0, questionCount: 0, lessonCount: 4 });
  assert.equal(seo.title, 'Grade 3 Math: Fractions | Free Lessons');
  assert.match(seo.description, /4 short lessons/);
});
