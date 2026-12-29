/** Mensaje pensado para mostrarse al usuario. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
/** Un reintento no lo arregla: falta configuración, presupuesto agotado… */
export class PermanentError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = "PermanentError";
  }
}
export function publicMessage(e: unknown): string {
  return e instanceof UserError ? e.message : "Error interno. Consulta el registro de actividad.";
}
