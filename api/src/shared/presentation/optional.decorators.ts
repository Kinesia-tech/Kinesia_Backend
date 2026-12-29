import { ValidateIf } from 'class-validator';

/** Unlike IsOptional, an explicit null is still validated. */
export const IfPresent = () =>
  ValidateIf((_object, value: unknown) => value !== undefined);

/** Null means "delete it". */
export const IfNotCleared = () =>
  ValidateIf(
    (_object, value: unknown) => value !== undefined && value !== null,
  );
