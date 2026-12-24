import { Transform } from 'class-transformer';

/** Removes surrounding spaces before validating. Never use it on passwords. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
