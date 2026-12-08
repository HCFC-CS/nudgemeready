/**
 * Bank feeds are not configured.
 *
 * A future provider needs all of the following before any transaction is shown:
 * - An approved open-banking provider chosen by the product owner.
 * - Explicit consent on this phone before any bank is contacted.
 * - Read-only access. The app must not initiate payments.
 * - Tokens stored and refreshed on a server the app does not ship inside the client.
 * - A disconnect control that deletes imported transactions from this phone.
 * - Idempotent import ids so the same transaction is not stored twice.
 * - A review step before a suggested repeat becomes a commitment.
 * - Matching against a commitment the person already saved.
 * - No forecast row created from a merchant-name guess alone.
 *
 * Until those exist, My money and the cash forecast use only what the person enters.
 * Fixture transactions must never be written into the budget.
 */

export type BankFeedStatus = {
  available: false;
  providerId: null;
  title: "Not available";
  message: string;
};

export type BankTransactionFixture = {
  providerTransactionId: string;
  bookedOn: string;
  amountMinor: number;
  currency: "GBP";
  merchant: string;
};

export interface BankFeedProvider {
  readonly available: boolean;
  status(): BankFeedStatus;
  /** Never returns fixture rows as user data. */
  listTransactions(): BankTransactionFixture[] | null;
}

export const manualOnlyBankFeed: BankFeedProvider = {
  available: false,
  status() {
    return {
      available: false,
      providerId: null,
      title: "Not available",
      message: "Bank connection is not available. My money uses what you enter on this phone."
    };
  },
  listTransactions() {
    return null;
  }
};

export function bankFeedStatus(provider: BankFeedProvider = manualOnlyBankFeed): BankFeedStatus {
  return provider.status();
}
