import Link from 'next/link';
import LessonImport from '@/components/Admin/LessonImport';

export default function ImportLessonsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
          Import Lessons
        </h1>
        <p className="text-gray-600">
          Add a group of lessons at once. Lessons you already have are never changed.{' '}
          <Link href="/admin/lessons" className="text-indigo-600 hover:text-indigo-700 font-medium">
            Back to lessons
          </Link>
        </p>
      </div>
      <LessonImport />
    </div>
  );
}
