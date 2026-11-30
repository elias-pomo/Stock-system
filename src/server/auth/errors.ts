/** Errores que se muestran al usuario: el mensaje está en español y dice qué hacer. */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "No tenés permiso para hacer esta acción.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Tu sesión terminó. Ingresá de nuevo.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "No encontramos lo que buscás.") {
    super(message);
    this.name = "NotFoundError";
  }
}
