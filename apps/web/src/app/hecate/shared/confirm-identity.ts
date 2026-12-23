import { UserVerificationDialogComponent } from "@bitwarden/auth/angular";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import { VerificationType } from "@bitwarden/common/auth/enums/verification-type";
import { SecretVerificationRequest } from "@bitwarden/common/auth/models/request/secret-verification.request";
import { VerificationWithSecret } from "@bitwarden/common/auth/types/verification";
import { DialogService } from "@bitwarden/components";

/**
 * Asks for the master password or a one-time code and returns the proof for the server, or
 * `undefined` when the person cancels.
 *
 * The request itself is sent by the caller after the dialog closed. The dialog reports every error
 * as a wrong password and would hide the reason, for example that a second owner has to agree.
 */
export async function confirmIdentity(
  dialogService: DialogService,
  userVerificationService: UserVerificationService,
  options: { title: string; bodyText?: string; danger?: boolean },
): Promise<SecretVerificationRequest | undefined> {
  let proof: SecretVerificationRequest | undefined;
  await UserVerificationDialogComponent.open(dialogService, {
    title: options.title,
    bodyText: options.bodyText,
    confirmButtonOptions: {
      text: options.title,
      type: options.danger ? "danger" : "primary",
    },
    verificationType: {
      type: "custom",
      verificationFn: async (verification: VerificationWithSecret) => {
        // A one-time code is used up by checking it, so only the server checks that one.
        if (verification.type === VerificationType.MasterPassword) {
          await userVerificationService.verifyUser(verification);
        }
        proof = await userVerificationService.buildRequest(verification);
        return true;
      },
    },
  });
  return proof;
}
