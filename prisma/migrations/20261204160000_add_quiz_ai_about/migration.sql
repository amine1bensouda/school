-- Résumé « About this quiz » généré par IA, mis en cache par quiz.
ALTER TABLE "quizzes" ADD COLUMN IF NOT EXISTS "aiAbout" TEXT;
ALTER TABLE "quizzes" ADD COLUMN IF NOT EXISTS "aiAboutHash" TEXT;
