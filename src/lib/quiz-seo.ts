import { generateSlug, stripHtml } from '@/lib/utils';
import type { Quiz } from '@/lib/types';
import { truncateMetaDescription } from '@/lib/seo-meta';

/**
 * Titres et descriptions Google calculés à l'affichage pour les quiz et les
 * modules. Rien n'est écrit en base : un titre saisi dans l'admin garde la
 * priorité et les questions ne sont jamais touchées.
 */
const MAX_TITLE = 60;

export type SeoText = { title: string; heading: string; description: string };

function clean(value: string | null | undefined): string {
  return stripHtml(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/fuctions/gi, 'Functions')
    .replace(/\s+/g, ' ')
    .trim();
}

export function seoCourseName(title: string, slug = ''): string {
  const text = `${slug} ${title}`.toLowerCase().replace(/[-_/]+/g, ' ');
  const grade = text.match(/\bgrade (\d{1,2})\b/);
  if (grade) return `Grade ${grade[1]} Math`;
  if (/\bkindergarten\b/.test(text)) return 'Kindergarten Math';
  if (/\bpsat 8 9\b/.test(text)) return 'PSAT 8/9 Math';
  if (/\bpsat\b/.test(text)) return 'PSAT/NMSQT Math';
  if (/\bap\b/.test(text)) {
    if (/precalculus/.test(text)) return 'AP Precalculus';
    if (/statistics/.test(text)) return 'AP Statistics';
    if (/calculus bc/.test(text)) return 'AP Calculus BC';
    if (/calculus ab/.test(text)) return 'AP Calculus AB';
  }
  if (/\bsat\b/.test(text)) return /reading/.test(text) ? 'SAT Reading' : 'SAT Math';
  if (/\bact\b/.test(text)) return 'ACT Math';
  if (/\bged\b/.test(text)) return 'GED Math';
  if (/\bgre\b/.test(text)) return 'GRE Quantitative';
  return clean(title).replace(/\s+(q-?bank|question bank|course|couse)$/i, '');
}

/** Modules qui regroupent plusieurs notions : le titre du quiz est plus précis. */
const UMBRELLA =
  /^(heart of algebra|advanced math|problem[\s-]?solving (and|&) data analysis|geometry (and|&) trigonometry|(polynomial|exponential|trigonometric) .*functions|parametric functions.*)$/i;

/** [motif, nom court, notions travaillées] — le premier qui correspond gagne. */
const TOPICS: Array<[RegExp, string, string]> = [
  [/margin of error|sample statistics/i, 'Margin of Error', 'samples, estimates and margin of error'],
  [/statistical claims/i, 'Evaluating Statistical Claims', 'surveys, observational studies and experiments'],
  [/sampling/i, 'Sampling & Experiments', 'sampling methods, bias and experimental design'],
  [/exploring data/i, 'Exploring Data', 'graphs, center, spread, z-scores and regression'],
  [/random variables/i, 'Probability & Random Variables', 'probability rules, random variables and distributions'],
  [/^inference/i, 'Inference', 'confidence intervals and significance tests'],
  [/one[\s-]variable data/i, 'One-Variable Data', 'mean, median, spread and distributions'],
  [/two[\s-]variable data|scatterplot/i, 'Scatterplots & Two-Variable Data', 'scatterplots, trends and linear models'],
  [/graphs & data/i, 'Graphs & Data Interpretation', 'reading graphs, tables and trends'],
  [/graphing quadratics/i, 'Graphing Quadratics', 'the vertex, axis of symmetry and intercepts'],
  [/limits/i, 'Limits & Continuity', 'one-sided limits, asymptotes and continuity'],
  [/applications of differential/i, 'Applications of Derivatives', 'related rates, extrema and curve analysis'],
  [/antidifferentiation/i, 'Antidifferentiation', 'antiderivatives and integration techniques'],
  [/definite integral/i, 'Definite Integrals', 'Riemann sums and the Fundamental Theorem of Calculus'],
  [/applications of integration/i, 'Applications of Integration', 'area, volume and accumulation'],
  [/differential equations/i, 'Differential Equations', 'slope fields and separable equations'],
  [/^differentiation/i, 'Differentiation', 'the power, product, quotient and chain rules'],
  [/sequences and series/i, 'Sequences & Series', 'convergence tests and power series'],
  [/^sequences/i, 'Sequences', 'arithmetic and geometric sequences'],
  [/rate of change/i, 'Rates of Change', 'average rates of change and how functions behave'],
  [/polynomial operations/i, 'Polynomial Operations & Zeros', 'polynomial operations, factors and zeros'],
  [/polynomial & rational/i, 'Polynomial & Rational Functions', 'zeros, end behavior and asymptotes'],
  [/polynomial/i, 'Polynomial Functions', 'zeros, multiplicity and end behavior'],
  [/fractions & rational/i, 'Fractions & Rational Expressions', 'fraction operations and rational expressions'],
  [/rational expressions/i, 'Rational Expressions', 'simplifying, adding and multiplying rational expressions'],
  [/rational functions/i, 'Rational Functions', 'asymptotes, holes and end behavior'],
  [/exponential growth/i, 'Exponential Growth & Decay', 'growth factors, decay rates and models'],
  [/exponential and log/i, 'Exponential & Log Functions', 'exponential models, logarithms and their graphs'],
  [/^exponents/i, 'Exponents', 'exponent rules and radicals'],
  [/logarithm/i, 'Logarithms', 'log rules and logarithmic equations'],
  [/trigonometric and polar/i, 'Trig & Polar Functions', 'sinusoidal graphs, identities and polar functions'],
  [/parametric/i, 'Parametric, Vectors & Matrices', 'parametric functions, vectors and matrices'],
  [/right triangles/i, 'Right Triangles & Trigonometry', 'the Pythagorean theorem, sine, cosine and tangent'],
  [/^trigonometry/i, 'Trigonometry', 'sine, cosine, tangent and trig identities'],
  [/lines\W+(and )?angles/i, 'Lines, Angles & Triangles', 'parallel lines, angle relationships and triangles'],
  [/^angles/i, 'Angles', 'angle relationships, parallel lines and polygons'],
  [/^lines/i, 'Lines', 'slope, intercepts and parallel or perpendicular lines'],
  [/^distances/i, 'Distance', 'the distance formula, midpoints and number lines'],
  [/perimeter|area (&|and) volume/i, 'Area & Volume', 'area, perimeter and volume formulas'],
  [/circles?,? ellipses/i, 'Circles & Conic Sections', 'circle equations, ellipses and conic sections'],
  [/^circles/i, 'Circles', 'circle equations, arcs, sectors and angles'],
  [/^geometry/i, 'Geometry', 'triangles, polygons and coordinate geometry'],
  [/transformations of functions/i, 'Function Transformations', 'shifts, reflections and stretches of graphs'],
  [/transformations/i, 'Transformations', 'translations, reflections, rotations and dilations'],
  [/complex numbers/i, 'Complex Numbers', 'operations with i and complex solutions'],
  [/equivalent expressions/i, 'Equivalent Expressions', 'factoring, expanding and rewriting expressions'],
  [/nonlinear equations/i, 'Nonlinear Equations', 'quadratic, radical and nonlinear systems'],
  [/nonlinear functions/i, 'Nonlinear Functions', 'quadratic and exponential functions and their graphs'],
  [/quadratic/i, 'Quadratics', 'factoring, the quadratic formula and parabolas'],
  [/systems? of (linear )?inequalities/i, 'Systems of Inequalities', 'graphing and solving systems of inequalities'],
  [/systems? of/i, 'Systems of Equations', 'substitution, elimination and word problems'],
  [/linear inequalities/i, 'Linear Inequalities', 'solving, graphing and interpreting inequalities'],
  [/inequalities/i, 'Inequalities', 'solving and graphing inequalities'],
  [/linear equations \(2|equations in two var/i, 'Two-Variable Linear Equations', 'slope, intercepts and standard form'],
  [/linear equations/i, 'Linear Equations', 'solving and building one-variable equations'],
  [/linear functions/i, 'Linear Functions', 'slope, intercepts and linear models'],
  [/linear relationships/i, 'Linear Relationships', 'slope, rate of change and linear models'],
  [/equations/i, 'Solving Equations', 'isolating variables and checking solutions'],
  [/order of operations/i, 'Order of Operations & Fractions', 'order of operations, LCM, GCF and fractions'],
  [/factors/i, 'Factors & Multiples', 'primes, GCF and LCM'],
  [/factorization/i, 'Factoring & Simplifying', 'factoring and simplifying expressions'],
  [/numbers? & operations/i, 'Numbers & Operations', 'integers, order of operations and number properties'],
  [/ratios|rates/i, 'Ratios & Rates', 'ratios, unit rates and proportions'],
  [/percent/i, 'Percentages', 'percent change, discounts and percent of a number'],
  [/averages/i, 'Averages', 'mean, median, mode and weighted averages'],
  [/probability/i, 'Probability', 'simple, compound and conditional probability'],
  [/statistics/i, 'Statistics', 'mean, median, spread and data displays'],
  [/^functions/i, 'Functions', 'function notation, domain, range and graphs'],
  [/word problems/i, 'Word Problems', 'turning real situations into equations'],
];

/** Notions couvertes par les modules qui regroupent plusieurs sujets. */
const UMBRELLA_SKILLS: Array<[RegExp, string]> = [
  [/^heart of algebra/i, 'linear equations, functions, systems and inequalities'],
  [/^advanced math/i, 'equivalent expressions, quadratics and nonlinear functions'],
  [/^problem/i, 'ratios, percentages, data and probability'],
  [/^geometry (and|&) trig/i, 'area, volume, angles, triangles and circles'],
];

function findTopic(text: string) {
  const match = TOPICS.find(([pattern]) => pattern.test(text));
  return match && { name: match[1], skills: match[2] };
}

function moduleTopic(moduleTitle: string): string {
  return clean(moduleTitle)
    .replace(/^(heart of algebra|advanced math|problem[\s-]?solving (?:and|&) data analysis|geometry (?:and|&) trigonometry)\s*[:–-]\s*/i, '')
    .trim();
}

type Kind =
  | { type: 'exam'; number: string }
  | { type: 'mini' | 'frq' | 'hard' | 'mixed' | 'topic' };

/** Même calcul partout (page, données structurées) à partir d'un quiz chargé. */
export function seoForQuiz(quiz: Quiz): SeoText | null {
  return buildQuizSeo({
    title: quiz.title.rendered,
    slug: quiz.slug,
    moduleTitle: quiz.course?.moduleTitle,
    courseTitle: quiz.course?.title,
    courseSlug: quiz.course?.slug,
    questionCount: quiz.acf?.nombre_questions || quiz.acf?.questions?.length,
    durationMinutes: quiz.acf?.duree_estimee,
  });
}

function moduleKind(moduleTitle: string): Kind {
  const text = clean(moduleTitle);
  const exam = text.match(/^full(?:[\s-]length)? practice exams?\s*(\d*)/i);
  if (exam) return { type: 'exam', number: exam[1] };
  if (/mini[\s-]?exam/i.test(text)) return { type: 'mini' };
  if (/free[\s-]?response/i.test(text)) return { type: 'frq' };
  if (/^advanced quizzes/i.test(text)) return { type: 'hard' };
  if (/previous tests|^real .*problems/i.test(text)) return { type: 'mixed' };
  return { type: 'topic' };
}

function quizNumber(title: string, slug: string): string {
  const inTitle = title.match(/(?:quiz|exam|set)\s*#?\s*(\d{1,3})\b/i) || title.match(/\b(\d{1,3})$/);
  if (inTitle) return inTitle[1];
  return slug.match(/(?:^|[-\s])(\d{1,3})$/)?.[1] || '';
}

/** Garde la version la plus complète qui tient dans la limite de Google. */
function fit(...options: string[]): string {
  return options.find((option) => option.length <= MAX_TITLE) ?? options[options.length - 1];
}

/** Phrase complète + la plus longue fin qui tient, plutôt qu'une coupe avec « … ». */
function describe(lead: string, ...endings: string[]): string {
  const full = [...endings.map((ending) => `${lead} ${ending}`), lead].find((text) => text.length <= 158);
  return full ?? truncateMetaDescription(lead);
}

const CHECK = ['Practice online and check your answers.', 'Check your answers online.', 'Answers included.'];

const count = (n: number, noun: string) => (n > 0 ? `${n} ${noun}${n === 1 ? '' : 's'}` : `${noun}s`);

export function buildQuizSeo(params: {
  title: string;
  slug?: string | null;
  moduleTitle?: string | null;
  courseTitle?: string | null;
  courseSlug?: string | null;
  questionCount?: number | null;
  durationMinutes?: number | null;
}): SeoText | null {
  const quizTitle = clean(params.title);
  const moduleTitle = clean(params.moduleTitle);
  if (!params.courseTitle || !moduleTitle) return null;

  const course = seoCourseName(params.courseTitle, params.courseSlug || '');
  const slug = (params.slug || '').trim();
  const number = quizNumber(quizTitle, slug);
  const questions = params.questionCount || 0;
  const minutes = params.durationMinutes || 0;
  const timed = minutes > 0 ? ` in ${minutes} minutes` : '';
  const kind = moduleKind(moduleTitle);
  const done = (title: string, heading: string, lead: string, ...endings: string[]): SeoText => ({
    title,
    heading,
    description: describe(lead, ...endings),
  });

  if (kind.type === 'exam') {
    const exam = `${course} Practice Test ${kind.number || number}`.trim();
    const part = kind.number ? quizTitle : '';
    const heading = part ? `${exam}: ${part}` : exam;
    return done(
      fit(`${heading} (Free)`, heading),
      heading,
      `Take ${heading} free online. Answer ${count(questions, 'question')}${timed}, then check your answers and find the topics to review.`
    );
  }
  if (kind.type === 'mini') {
    const heading = `${course} Mini Exam ${number}`.trim();
    return done(
      fit(`${heading}: Free Timed Practice Test`, `${heading}: Free Practice`, heading),
      heading,
      `Short on time? ${heading} has ${count(questions, 'mixed-topic question')}${timed}.`,
      'Free online practice with answers, so you can check your pace and accuracy.',
      'Free online practice with answers included.'
    );
  }
  if (kind.type === 'frq') {
    const heading = `${course} Free Response Questions: Set ${number}`.replace(/: Set $/, '');
    return done(
      fit(`${course} FRQ Practice Set ${number}: Questions & Answers`, `${course} FRQ Practice Set ${number}`),
      heading,
      `Practice ${course} FRQs with set ${number}: ${count(questions, 'free response question')} with worked answers. Write out your steps, then compare them with the solution.`
    );
  }
  if (kind.type === 'hard') {
    const heading = `Hard ${course} Questions: Quiz ${number}`;
    return done(
      fit(`${heading} (With Answers)`, heading),
      heading,
      `Aim for a top score with hard ${course} quiz ${number}: ${count(questions, 'challenging question')}${timed}. Free online practice with answers to check your work.`
    );
  }
  if (kind.type === 'mixed') {
    const heading = `${course} Practice Problems: Quiz ${number}`;
    return done(
      fit(`${heading} (With Answers)`, heading),
      heading,
      `Solve ${count(questions, `mixed ${course} problem`)} in practice quiz ${number}${timed ? `,${timed}` : ''}. Free online with answers, covering algebra, data analysis, geometry and more.`
    );
  }

  const level = quizTitle.match(/\b(fundamental|intermediate|advanced)\s+quiz\b/i)?.[1];
  const umbrella = UMBRELLA.test(moduleTitle);
  const fromModule = moduleTopic(moduleTitle);
  const topic = (umbrella && findTopic(quizTitle)) || findTopic(fromModule) || { name: fromModule, skills: '' };
  const base = `${course} ${topic.name}`;
  const heading = number ? `${base}: Quiz ${number}` : `${base} Quiz`;
  const levelName = level && level[0].toUpperCase() + level.slice(1).toLowerCase();
  return done(
    fit(
      ...(levelName ? [`${heading} (${levelName} Practice)`, `${heading} (${levelName})`] : []),
      `${heading} (Free Practice)`,
      `${heading} (Free)`,
      heading
    ),
    heading,
    `Free ${base} quiz${number ? ` ${number}` : ''}: ${count(questions, `${level ? `${level.toLowerCase()} ` : ''}question`)}` +
      `${topic.skills ? ` on ${topic.skills}` : ''}.`,
    ...CHECK
  );
}

export function buildModuleSeo(params: {
  title: string;
  courseTitle: string;
  courseSlug: string;
  quizCount: number;
  questionCount: number;
  lessonCount: number;
}): SeoText & { skills: string } {
  const course = seoCourseName(params.courseTitle, params.courseSlug);
  const { quizCount, questionCount, lessonCount } = params;
  const kind = moduleKind(params.title);
  const done = (title: string, heading: string, description: string, skills = '') => ({
    title,
    heading,
    description: truncateMetaDescription(description),
    skills,
  });
  const total = questionCount > 0 ? ` and ${count(questionCount, 'question')}` : '';

  if (quizCount === 0) {
    const topic = moduleTopic(params.title);
    const heading = `${course}: ${topic}`;
    return done(
      fit(`${heading} | Free Lessons`, heading),
      heading,
      `Free ${course} lessons on ${topic.replace(/ & /g, ' and ').toLowerCase()}. ${count(lessonCount, 'short lesson')} with pictures and practice questions for kids, parents and teachers.`
    );
  }
  if (kind.type === 'exam' && kind.number) {
    const heading = `${course} Practice Test ${kind.number}`;
    return done(
      `${heading} (Free, With Answers)`,
      heading,
      `Take ${heading} free online. It has ${count(quizCount, 'section')}${total}. Work through each part, then check your answers and review your mistakes.`
    );
  }
  const named: Partial<Record<Kind['type'], [string, string]>> = {
    exam: ['Practice Tests', 'full practice test'],
    mini: ['Mini Exams', 'timed mini exam'],
    frq: ['Free Response Questions', 'free response set'],
    hard: ['Hard Questions', 'challenging quiz'],
    mixed: ['Practice Problems', 'mixed practice quiz'],
  };
  const special = named[kind.type];
  if (special) {
    const heading = `${course} ${special[0]}`;
    const plural = special[1].endsWith('quiz') ? `${special[1]}zes` : `${special[1]}s`;
    return done(
      fit(`${heading}: Free Online Practice With Answers`, `${heading}: Free Practice With Answers`, `${heading}: Free Practice`),
      heading,
      `Free ${heading}: ${quizCount} ${quizCount === 1 ? special[1] : plural}${total}. Practice online at your own pace and check your answers after each one.`
    );
  }
  const name = moduleTopic(params.title);
  const umbrella = UMBRELLA_SKILLS.find(([pattern]) => pattern.test(name));
  const topic = umbrella ? { name, skills: umbrella[1] } : findTopic(name) || { name, skills: '' };
  const heading = `${course} ${topic.name} Practice`;
  return done(
    fit(`${heading}: Free Questions & Answers`, `${heading}: Free Quizzes`, `${heading} (Free)`, heading),
    heading,
    describe(`Free ${heading}: ${quizCount} quiz${quizCount === 1 ? '' : 'zes'}${total}${topic.skills ? ` on ${topic.skills}` : ''}.`, ...CHECK),
    topic.skills
  );
}

/**
 * Adresse publique de chaque module, dans l'ordre du cours. Basée sur le titre :
 * certains slugs en base ne correspondent pas à leur module.
 */
export function moduleTopicSlugs(modules: Array<{ title: string }>): string[] {
  const used = new Set<string>();
  return modules.map((module, index) => {
    const base = generateSlug(clean(module.title)) || `topic-${index + 1}`;
    let slug = base;
    for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}

export function topicPath(courseSlug: string, topicSlug: string): string {
  return `/quiz/course/${encodeURIComponent(courseSlug)}/topic/${topicSlug}`;
}
