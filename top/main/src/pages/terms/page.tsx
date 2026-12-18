import { Link } from 'react-router-dom';

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4 sm:px-6 lg:px-8">
      <article className="max-w-4xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">Legal</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Terms of Service</h1>
        <p className="mt-3 text-sm text-gray-500">Last updated: November 22, 2026</p>

        <div className="mt-8 space-y-8 text-gray-700 leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-gray-900">Acceptance of terms</h2>
            <p className="mt-3">
              By using this website, submitting a form, or completing a transaction, you agree to these
              terms and to applicable laws in Uganda. If you do not agree, please discontinue use of the
              website.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Website use</h2>
            <p className="mt-3">
              You may use this website for lawful, non-commercial informational purposes. You must not
              attempt to disrupt the service, interfere with security controls, submit fraudulent
              information, or use the website in a way that harms children, beneficiaries, donors,
              volunteers, or the organization.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Donations and purchases</h2>
            <p className="mt-3">
              Donations are voluntary and are subject to confirmation by the payment provider. Merchandise
              and sponsorship orders are subject to availability and stated fulfillment terms. Donation
              and refund requests may be reviewed individually where the circumstances require.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Content and intellectual property</h2>
            <p className="mt-3">
              Website content, branding, images, and materials are owned or lawfully used by Educate an
              Orphan Uganda. Reproduction or commercial reuse requires prior written permission.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Privacy</h2>
            <p className="mt-3">
              Personal information is handled according to our{' '}
              <Link to="/privacy" className="font-semibold text-teal-700 hover:text-teal-800">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Limitation and changes</h2>
            <p className="mt-3">
              We may update these terms or modify the website at any time. Website information is provided
              in good faith but may be updated as programs, reporting, and operational needs change.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Contact</h2>
            <p className="mt-3">
              Questions about these terms may be submitted through our{' '}
              <Link to="/contact" className="font-semibold text-teal-700 hover:text-teal-800">
                contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </div>
  );
}
