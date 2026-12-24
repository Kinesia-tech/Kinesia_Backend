import { isCalendarDate } from '../../../shared/domain/calendar.js';
import { InvalidFieldError } from '../../../shared/domain/domain-error.js';

export const ADULT_AGE = 18;
const MAX_AGE = 120;

/** Both dates are YYYY-MM-DD. The birthday itself already counts. */
export function ageOn(today: string, birthDate: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  const hadBirthday = today.slice(5) >= birthDate.slice(5);
  return hadBirthday ? years : years - 1;
}

/** Accounts without a birth date (institutions, administrators) belong to adults. */
export function isMinorOn(today: string, birthDate: string | null): boolean {
  return birthDate !== null && ageOn(today, birthDate) < ADULT_AGE;
}

export function assertBirthDate(today: string, birthDate: string): void {
  if (!isCalendarDate(birthDate)) {
    throw new InvalidFieldError(
      'birthDate',
      'Escribe una fecha que exista, con el formato AAAA-MM-DD.',
    );
  }
  // YYYY-MM-DD sorts like the dates it represents.
  if (birthDate > today) {
    throw new InvalidFieldError(
      'birthDate',
      'La fecha de nacimiento no puede ser futura.',
    );
  }
  if (ageOn(today, birthDate) > MAX_AGE) {
    throw new InvalidFieldError(
      'birthDate',
      'Revisa el año de la fecha de nacimiento.',
    );
  }
}
