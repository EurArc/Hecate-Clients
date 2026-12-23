import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { SharedUnlockSettingsService } from "@bitwarden/common/key-management/shared-unlock";
import { LogService } from "@bitwarden/logging";
import { UnlockService } from "@bitwarden/unlock";
import { UserId } from "@bitwarden/user-core";

/**
 * Unlocks the accounts that opted in to being unlocked along with another one, when they share its
 * master password. The password is only tried locally and is neither stored nor sent anywhere.
 */
@Injectable({ providedIn: "root" })
export class OtherAccountsUnlockService {
  private readonly authService = inject(AuthService);
  private readonly sharedUnlockSettingsService = inject(SharedUnlockSettingsService);
  private readonly unlockService = inject(UnlockService);
  private readonly logService = inject(LogService);

  /**
   * @param unlockedUserId The account the user just unlocked.
   * @param masterPassword The master password they unlocked it with.
   */
  async unlockOthers(unlockedUserId: UserId, masterPassword: string): Promise<void> {
    for (const userId of await this.lockedAccounts(unlockedUserId)) {
      try {
        await this.unlockService.unlockWithMasterPassword(userId, masterPassword);
      } catch {
        // Expected whenever the account has another master password, or none.
        this.logService.debug("[OtherAccountsUnlockService] An account stays locked.");
      }
    }
  }

  private async lockedAccounts(unlockedUserId: UserId): Promise<UserId[]> {
    const statuses = await firstValueFrom(this.authService.authStatuses$);
    const locked = (Object.keys(statuses) as UserId[]).filter(
      (userId) => userId !== unlockedUserId && statuses[userId] === AuthenticationStatus.Locked,
    );
    const optedIn = await Promise.all(
      locked.map((userId) =>
        firstValueFrom(this.sharedUnlockSettingsService.unlockWithOtherAccounts$(userId)),
      ),
    );
    return locked.filter((_, index) => optedIn[index]);
  }
}
