import { Construction } from 'lucide-react';
import AdminLayout from './AdminLayout.tsx';

interface AdminUnavailableProps {
  title: string;
  description: string;
}

export default function AdminUnavailable({ title, description }: AdminUnavailableProps) {
  return (
    <AdminLayout>
      <div className="max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-2xl mx-auto mt-10 bg-white border border-gray-200 rounded-xl shadow-sm p-8 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
            <Construction className="h-6 w-6 text-amber-700" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-gray-900">{title}</h1>
          <p className="mt-3 text-sm text-gray-600">{description}</p>
          <span className="mt-5 inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
            Coming soon — API integration in progress
          </span>
        </div>
      </div>
    </AdminLayout>
  );
}
