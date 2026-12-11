const TYPED_QUESTION_TYPES = new Set([
  'textelibre',
  'text_input',
  'open_ended',
  'short_answer',
  'fill_in_the_blank',
  'fill_in_blank',
  'fill_blank',
  'essay',
  'single_line',
  'text',
]);

export function isTypedQuestionType(type: string | null | undefined): boolean {
  return TYPED_QUESTION_TYPES.has((type || '').trim().toLowerCase());
}
