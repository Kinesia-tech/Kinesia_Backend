import type { Clock } from '../domain/clock.port.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
