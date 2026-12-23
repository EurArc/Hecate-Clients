import { Observable } from "rxjs";

import { UserId } from "../../types/guid";

export abstract class SharedUnlockSettingsService {
  abstract allowSharingUnlockStateWithDesktop$(userId: UserId): Observable<boolean>;
  abstract setAllowSharingUnlockStateWithDesktop(value: boolean, userId: UserId): Promise<void>;

  /**
   * Whether shared unlock is disabled for the user on the current device. Set when the user proceeds
   * through the login-decryption-options screen without trusting the device: a trusted-device
   * encryption (TDE) device the user declined to trust must not participate in shared unlock, since
   * receiving/sharing the User Key would bypass the device-trust requirement. Cleared on logout, so a
   * subsequent login can re-establish trust.
   */
  abstract unlockSharingDisabled$(userId: UserId): Observable<boolean>;
  abstract setUnlockSharingDisabled(userId: UserId, value: boolean): Promise<void>;

  /**
   * Whether this account is unlocked along with another account on this device when the master
   * password entered for that account is also the master password of this one. Off by default, so
   * every account opts in on its own.
   */
  abstract unlockWithOtherAccounts$(userId: UserId): Observable<boolean>;
  abstract setUnlockWithOtherAccounts(userId: UserId, value: boolean): Promise<void>;
}
