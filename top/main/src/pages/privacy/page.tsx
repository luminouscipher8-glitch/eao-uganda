import { Link } from 'react-router-dom';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4 sm:px-6 lg:px-8">
      <article className="max-w-4xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">Legal</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Privacy Policy</h1>
        <p className="mt-3 text-sm text-gray-500">Last updated: November 22, 2026</p>

        <div className="mt-8 space-y-8 text-gray-700 leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-gray-900">Information we collect</h2>
            <p className="mt-3">
              We collect information you voluntarily provide through contact, volunteer, newsletter,
              donation, and sponsorship forms. This may include your name, email address, telephone
              number, mailing address, and the details needed to process a request or payment.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">How we use information</h2>
            <p className="mt-3">
              We use submitted information to respond to inquiries, coordinate programs and volunteers,
              process transactions, send requested updates, comply with legal obligations, and improve
              the safety and quality of our services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Payments and third parties</h2>
            <p className="mt-3">
              Payment processing may be handled by approved providers such as Pesapal. We do not request
              or store full payment-card details on this website. Provider privacy and security terms
              apply to information submitted directly through their systems.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Data protection and retention</h2>
            <p className="mt-3">
              We apply reasonable administrative and technical safeguards and retain information only
              for as long as necessary for program operations, financial records, legal compliance,
              dispute resolution, or legitimate organizational purposes.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Your choices</h2>
            <p className="mt-3">
              You may request access, correction, or deletion of personal information by contacting us.
              Newsletter recipients may unsubscribe using the instructions included in their email.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">Contact us</h2>
            <p className="mt-3">
              For privacy questions or requests, please use our{' '}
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
