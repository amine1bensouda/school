import K12PageForm from '@/components/Admin/K12PageForm';
import { getK12PageSettings } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

export default async function AdminK12Page() {
  const settings = await getK12PageSettings();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
          K-12 page
        </h1>
        <p className="text-gray-600">
          Paste HTML to display on the public K-12 page at /k12
        </p>
      </div>
      <K12PageForm initialHtml={settings.k12LandingHtml || ''} />
    </div>
  );
}
