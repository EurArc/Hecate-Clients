import { Injectable, Injector, inject } from "@angular/core";

import { LoggingErrorHandler } from "@bitwarden/angular/platform/services/logging-error-handler";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { ValidationService } from "@bitwarden/common/platform/abstractions/validation.service";

/**
 * Shows the server's reason when it refuses an action and the page does not handle that itself.
 * 401 and 404 stay silent: the app signs out on the first and asks for optional data with the second.
 */
@Injectable()
export class NotifyingErrorHandler extends LoggingErrorHandler {
  private readonly services = inject(Injector);

  override handleError(error: unknown): void {
    super.handleError(error);
    // A rejected promise arrives wrapped by zone.js.
    const cause = (error as { rejection?: unknown })?.rejection ?? error;
    if (cause instanceof ErrorResponse && [400, 403, 409, 422, 429].includes(cause.statusCode)) {
      this.services.get(ValidationService).showError(cause);
    }
  }
}
