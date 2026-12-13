export class DomainError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, code = 'CONFLICT') {
    super(message, 409, code);
  }
}

export class DuplicateEmailError extends ConflictError {
  constructor(message = 'An account with this email already exists') {
    super(message, 'DUPLICATE_EMAIL');
  }
}
export class UnauthorizedError extends DomainError {
  constructor(message = 'Invalid email or password') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403, 'FORBIDDEN');
  }
}
export class DuplicateEventCodeError extends ConflictError {
  constructor(message = 'An event with this event code already exists') {
    super(message, 'DUPLICATE_EVENT_CODE');
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}