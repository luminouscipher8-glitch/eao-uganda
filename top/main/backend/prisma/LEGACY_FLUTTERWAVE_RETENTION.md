# Legacy Flutterwave field retention

The `Donation.flutterwaveTxRef` and `Donation.flutterwaveTransactionId` columns are retained only for migration compatibility. New payment writes must use the Pesapal `Payment` and `Donation.payment_id` models.

## Removal checklist

Do not remove these columns until all of the following are verified:

1. Production and staging databases contain no reconciliation records that depend on these values.
2. A provider migration audit confirms every legacy transaction is mapped to its current payment record or explicitly archived.
3. Reporting and export jobs no longer reference the legacy fields.
4. A Prisma migration has been reviewed and a database backup plus rollback plan exist.

After verification, create a new Prisma migration that drops:

- `donations.flutterwaveTxRef`
- `donations.flutterwaveTransactionId`
- the unique index on `donations.flutterwaveTxRef`

The migration must be tested against a production-schema snapshot before deployment.
