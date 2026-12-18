import AdminUnavailable from '../../../components/admin/AdminUnavailable.tsx';

export default function AdminNews() {
  return (
    <AdminUnavailable
      title="News & Updates"
      description="Article publishing and scheduled news management are not yet connected to the API."
    />
  );
}
