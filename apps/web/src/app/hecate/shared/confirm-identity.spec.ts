import { mock } from "jest-mock-extended";

import { UserVerificationDialogComponent } from "@bitwarden/auth/angular";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import { VerificationType } from "@bitwarden/common/auth/enums/verification-type";
import { VerificationWithSecret } from "@bitwarden/common/auth/types/verification";
import { DialogService } from "@bitwarden/components";

import { confirmIdentity } from "./confirm-identity";

describe("confirmIdentity", () => {
  const service = mock<UserVerificationService>();
  const dialogService = mock<DialogService>();
  const proof = { masterPasswordHash: "hash" };

  /** Lets the person enter this secret, or cancel without one. */
  function enter(secret?: VerificationWithSecret) {
    jest.spyOn(UserVerificationDialogComponent, "open").mockImplementation(async (_, options) => {
      if (secret != null && typeof options.verificationType === "object") {
        await options.verificationType.verificationFn(secret);
      }
      return { userAction: "confirm", verificationSuccess: true };
    });
  }

  beforeEach(() => {
    jest.resetAllMocks();
    service.buildRequest.mockResolvedValue(proof as never);
  });

  const confirm = () => confirmIdentity(dialogService, service, { title: "save" });

  it("returns nothing when the person cancels", async () => {
    enter();
    expect(await confirm()).toBeUndefined();
  });

  it("checks the master password while the dialog is still open", async () => {
    const secret = { type: VerificationType.MasterPassword, secret: "x" } as const;
    enter(secret);
    expect(await confirm()).toBe(proof);
    expect(service.verifyUser).toHaveBeenCalledWith(secret);
  });

  it("gives no proof for a wrong master password", async () => {
    service.verifyUser.mockRejectedValue(new Error("wrong"));
    enter({ type: VerificationType.MasterPassword, secret: "x" });
    await expect(confirm()).rejects.toThrow("wrong");
    expect(service.buildRequest).not.toHaveBeenCalled();
  });

  it("leaves a one-time code to the server, because checking uses it up", async () => {
    enter({ type: VerificationType.OTP, secret: "123456" });
    expect(await confirm()).toBe(proof);
    expect(service.verifyUser).not.toHaveBeenCalled();
  });
});
