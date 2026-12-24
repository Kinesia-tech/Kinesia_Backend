export const TRANSACTION_RUNNER = Symbol('TRANSACTION_RUNNER');

export interface TransactionRunner {
  /** Every repository called inside `work` joins the same transaction. Nested calls use savepoints. */
  run<T>(work: () => Promise<T>): Promise<T>;
}
