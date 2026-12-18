import AdminUnavailable from '../../../components/admin/AdminUnavailable.tsx';

export default function AdminVolunteers() {
  return (
    <AdminUnavailable
      title="Volunteers Management"
      description="Volunteer applications and assignment management are not yet connected to the API."
    />
  );
}
