import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";

import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { ValidationService } from "@bitwarden/common/platform/abstractions/validation.service";
import { LogService } from "@bitwarden/logging";

import { NotifyingErrorHandler } from "./notifying-error-handler";

describe("NotifyingErrorHandler", () => {
  const validation = mock<ValidationService>();
  let handler: NotifyingErrorHandler;

  beforeEach(() => {
    jest.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        NotifyingErrorHandler,
        { provide: ValidationService, useValue: validation },
        { provide: LogService, useValue: mock<LogService>() },
      ],
    });
    handler = TestBed.inject(NotifyingErrorHandler);
  });

  it("shows a refusal, also from a rejected promise", () => {
    const refusal = new ErrorResponse({ Message: "Zu oft" }, 429);
    handler.handleError(refusal);
    handler.handleError(Object.assign(new Error(), { rejection: refusal }));
    expect(validation.showError).toHaveBeenCalledTimes(2);
    expect(validation.showError).toHaveBeenCalledWith(refusal);
  });

  it.each([401, 404, 500])("only logs status %s", (status) => {
    handler.handleError(new ErrorResponse(null, status));
    handler.handleError(new Error("bug"));
    expect(validation.showError).not.toHaveBeenCalled();
  });
});
