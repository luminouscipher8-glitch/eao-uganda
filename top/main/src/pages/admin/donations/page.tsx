import AdminUnavailable from '../../../components/admin/AdminUnavailable.tsx';

export default function AdminDonations() {
  return (
    <AdminUnavailable
      title="Donations Management"
      description="Donation records and financial reporting are not yet connected to the API."
    />
  );
}
