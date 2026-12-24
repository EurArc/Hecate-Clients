import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { UserId } from "@bitwarden/common/types/guid";
import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import { DialogService } from "@bitwarden/components";

import { PasswordRepromptService } from "../services/password-reprompt.service";

import { CrossVaultDialogComponent } from "./cross-vault-dialog.component";
import { CrossVaultService, TransferAction } from "./cross-vault.service";

/** The "Duplicate" and "Move" actions of an item's menu. */
@Injectable({ providedIn: "root" })
export class CrossVaultActionsService {
  private readonly crossVaultService = inject(CrossVaultService);
  private readonly dialogService = inject(DialogService);
  private readonly passwordRepromptService = inject(PasswordRepromptService);

  /** Whether there is a vault to choose. With one only, the clone form does the same and more. */
  canCopyElsewhere(cipher: CipherViewLike, userId: UserId): boolean {
    return this.crossVaultService.targets(cipher, userId, TransferAction.Copy).length > 1;
  }

  canCopy(cipher: CipherViewLike, userId: UserId): boolean {
    return this.crossVaultService.targets(cipher, userId, TransferAction.Copy).length > 0;
  }

  canMove(cipher: CipherViewLike, userId: UserId): boolean {
    return this.crossVaultService.targets(cipher, userId, TransferAction.Move).length > 0;
  }

  /** Resolves to whether the item was duplicated. */
  async copy(cipher: CipherViewLike, userId: UserId): Promise<boolean> {
    if (!(await this.passwordRepromptService.passwordRepromptCheck(cipher, userId))) {
      return false;
    }
    if (CipherViewLikeUtils.hasFido2Credentials(cipher)) {
      const confirmed = await this.dialogService.openSimpleDialog({
        title: { key: "passkeyNotCopied" },
        content: { key: "passkeyNotCopiedAlert" },
        type: "info",
      });
      if (!confirmed) {
        return false;
      }
    }
    return this.openDialog(cipher, userId, TransferAction.Copy);
  }

  /** Resolves to whether the item was moved. */
  async move(cipher: CipherViewLike, userId: UserId): Promise<boolean> {
    return (
      (await this.passwordRepromptService.passwordRepromptCheck(cipher, userId)) &&
      (await this.openDialog(cipher, userId, TransferAction.Move))
    );
  }

  private async openDialog(cipher: CipherViewLike, userId: UserId, action: TransferAction) {
    const dialogRef = CrossVaultDialogComponent.open(this.dialogService, {
      cipher,
      userId,
      action,
    });
    return (await firstValueFrom(dialogRef.closed)) === true;
  }
}
