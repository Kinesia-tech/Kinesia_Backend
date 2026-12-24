import type { DatabaseHealthPort } from '../domain/database-health.port.js';
import type { HealthReport } from '../domain/health-report.js';

export class CheckHealthUseCase {
  constructor(private readonly database: DatabaseHealthPort) {}

  async execute(): Promise<HealthReport> {
    const reachable = await this.database.isReachable();
    return { healthy: reachable, database: reachable ? 'up' : 'down' };
  }
}
