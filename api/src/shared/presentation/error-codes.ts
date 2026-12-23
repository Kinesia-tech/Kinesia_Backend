import { HttpStatus } from '@nestjs/common';

export interface GenericError {
  code: string;
  message: string;
}

const BAD_REQUEST: GenericError = {
  code: 'BAD_REQUEST',
  message: 'La solicitud no es válida.',
};

const INTERNAL_ERROR: GenericError = {
  code: 'INTERNAL_ERROR',
  message: 'Ocurrió un error inesperado. Inténtalo de nuevo más tarde.',
};

/** Fallback code and Spanish message per status, used when an error carries no specific code (DEC-41). */
const GENERIC_ERRORS: Partial<Record<number, GenericError>> = {
  [HttpStatus.BAD_REQUEST]: BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHORIZED',
    message: 'Debes iniciar sesión.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: 'FORBIDDEN',
    message: 'No tienes permiso para realizar esta acción.',
  },
  [HttpStatus.NOT_FOUND]: {
    code: 'NOT_FOUND',
    message: 'El recurso solicitado no existe.',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: 'La operación no se puede realizar en el estado actual.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'La solicitud es demasiado grande.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: INTERNAL_ERROR,
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'El servicio no está disponible en este momento.',
  },
};

export function genericErrorFor(status: number): GenericError {
  return (
    GENERIC_ERRORS[status] ?? (status >= 500 ? INTERNAL_ERROR : BAD_REQUEST)
  );
}
