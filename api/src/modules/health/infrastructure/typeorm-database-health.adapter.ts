import type { DataSource } from 'typeorm';
import type { DatabaseHealthPort } from '../domain/database-health.port.js';

export const DATABASE_HEALTH_TIMEOUT_MS = 2000;

export class TypeormDatabaseHealthAdapter implements DatabaseHealthPort {
  constructor(
    private readonly dataSource: DataSource,
    private readonly timeoutMs: number = DATABASE_HEALTH_TIMEOUT_MS,
  ) {}

  async isReachable(): Promise<boolean> {
    if (!this.dataSource.isInitialized) {
      return false;
    }
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), this.timeoutMs);
    });
    const ping = this.dataSource.query('SELECT 1').then(
      () => true,
      () => false,
    );
    try {
      return await Promise.race([ping, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
