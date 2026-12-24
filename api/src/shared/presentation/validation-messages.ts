/** Spanish texts shared by every DTO, because `details` is shown to users (DEC-44). */
export const VALIDATION_MESSAGES = {
  unknownField: 'Este campo no está permitido.',
  required: 'Este campo es obligatorio.',
  text: 'Debe ser un texto.',
  boolean: 'Debe ser verdadero o falso.',
  email: 'Escribe un correo válido.',
  acceptTerms: 'Debes aceptar los términos.',
  minLength: (value: number) => `Debe tener al menos ${value} caracteres.`,
  maxLength: (value: number) => `Debe tener máximo ${value} caracteres.`,
  integer: 'Debe ser un número entero.',
  min: (value: number) => `Debe ser mayor o igual a ${value}.`,
  max: (value: number) => `Debe ser menor o igual a ${value}.`,
} as const;
