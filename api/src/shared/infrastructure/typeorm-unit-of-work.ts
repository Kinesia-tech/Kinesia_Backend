import { AsyncLocalStorage } from 'node:async_hooks';
import type { DataSource, EntityManager } from 'typeorm';
import type { TransactionRunner } from '../domain/transaction-runner.port.js';

/** Hands repositories the entity manager of the transaction in progress, or the default one. */
export class TypeormUnitOfWork implements TransactionRunner {
  private readonly active = new AsyncLocalStorage<EntityManager>();

  constructor(private readonly dataSource: DataSource) {}

  get manager(): EntityManager {
    return this.active.getStore() ?? this.dataSource.manager;
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.manager.transaction((manager) =>
      this.active.run(manager, work),
    );
  }
}
