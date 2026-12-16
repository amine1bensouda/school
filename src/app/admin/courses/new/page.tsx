import CourseForm from '@/components/Admin/CourseForm';

export default async function NewCoursePage({
  searchParams,
}: {
  searchParams?: Promise<{ world?: string }> | { world?: string };
}) {
  const resolved = await Promise.resolve(searchParams || {});
  const world = resolved.world === 'k12' ? 'k12' : 'quiz';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
          Create New Course
        </h1>
        <p className="text-gray-600">Fill out the form to create a new course</p>
      </div>
      <CourseForm defaultWorld={world} />
    </div>
  );
}
