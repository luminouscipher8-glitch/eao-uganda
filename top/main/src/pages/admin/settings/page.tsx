import AdminLayout from '../../../components/admin/AdminLayout.tsx';

export default function AdminSettings() {
  return (
    <AdminLayout>
      <div className="max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">System Settings</h1>
          <p className="mt-2 text-sm text-gray-700">
            Review organization and administration configuration.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="bg-white shadow-sm ring-1 ring-gray-900/5 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-900">Organization</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Organization</dt>
                <dd className="font-medium text-gray-900 text-right">Educate an Orphan Uganda</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-500">Admin area</dt>
                <dd className="font-medium text-gray-900">Protected</dd>
              </div>
            </dl>
          </section>

          <section className="bg-white shadow-sm ring-1 ring-gray-900/5 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-900">Configuration status</h2>
            <p className="mt-4 text-sm text-gray-600">
              Runtime settings such as authentication credentials and integrations should be managed
              through deployment environment variables, not editable source configuration.
            </p>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}
