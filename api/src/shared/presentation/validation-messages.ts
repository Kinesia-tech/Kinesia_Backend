/** Spanish texts shared by every DTO, because `details` is shown to users (DEC-44). */
export const VALIDATION_MESSAGES = {
  unknownField: 'Este campo no está permitido.',
  integer: 'Debe ser un número entero.',
  min: (value: number) => `Debe ser mayor o igual a ${value}.`,
  max: (value: number) => `Debe ser menor o igual a ${value}.`,
} as const;
