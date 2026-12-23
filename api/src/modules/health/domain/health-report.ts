export type ComponentStatus = 'up' | 'down';

export interface HealthReport {
  healthy: boolean;
  database: ComponentStatus;
}
