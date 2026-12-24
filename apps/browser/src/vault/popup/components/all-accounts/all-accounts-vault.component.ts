import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { combineLatest, map } from "rxjs";

import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { CipherRepromptType } from "@bitwarden/common/vault/enums";
import { CipherViewLikeUtils } from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import { LogService } from "@bitwarden/logging";
import { AccountItem, AllAccountsListComponent, PasswordRepromptService } from "@bitwarden/vault";

import { AccountSwitcherService } from "../../../../auth/popup/account-switching/services/account-switcher.service";
import { VaultPopupAutofillService } from "../../services/vault-popup-autofill.service";

/** The vault tab while several accounts are unlocked. */
@Component({
  selector: "app-all-accounts-vault",
  template: `
    <vault-all-accounts-list
      class="tw-h-full"
      [pageUrl]="pageUrl()"
      [canFill]="canFill()"
      [busy]="busy()"
      (openItem)="open($event)"
      (fillItem)="fill($event)"
    ></vault-all-accounts-list>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "tw-block tw-h-full" },
  imports: [AllAccountsListComponent],
})
export class AllAccountsVaultComponent {
  private readonly accountSwitcherService = inject(AccountSwitcherService);
  private readonly autofillService = inject(VaultPopupAutofillService);
  private readonly logService = inject(LogService);
  private readonly passwordRepromptService = inject(PasswordRepromptService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);

  protected readonly pageUrl = toSignal(
    this.autofillService.currentAutofillTab$.pipe(map((tab) => tab?.url ?? null)),
    { initialValue: null },
  );

  /** False on a blocked site and in a window that has no page to fill. */
  protected readonly canFill = toSignal(
    combineLatest([
      this.autofillService.autofillAllowed$,
      this.autofillService.currentTabIsOnBlocklist$,
    ]).pipe(map(([allowed, blocked]) => allowed && !blocked)),
    { initialValue: false },
  );

  protected async fill({ cipher, account }: AccountItem): Promise<void> {
    const id = CipherViewLikeUtils.getId(cipher);
    if (id != null) {
      // The list has asked for the master password already.
      await this.autofillService.doAutofill(
        { id, reprompt: cipher.reprompt as CipherRepromptType },
        true,
        true,
        account.isActive ? undefined : account.id,
      );
    }
  }

  /** Shows the item in the account that owns it, which becomes the active account. */
  protected async open({ cipher, account }: AccountItem): Promise<void> {
    if (
      this.busy() ||
      !(await this.passwordRepromptService.passwordRepromptCheck(cipher, account.id))
    ) {
      return;
    }
    this.busy.set(true);
    try {
      if (!account.isActive) {
        const result = await this.accountSwitcherService.selectAccount(account.id);
        if (result?.authenticationStatus !== AuthenticationStatus.Unlocked) {
          // The background routes to the lock or login page.
          return;
        }
      }
      await this.router.navigate(["/view-cipher"], {
        queryParams: {
          cipherId: CipherViewLikeUtils.getId(cipher),
          type: CipherViewLikeUtils.getType(cipher),
        },
      });
    } catch (e) {
      this.logService.error("[AllAccountsVaultComponent] Could not open the item", e);
    } finally {
      this.busy.set(false);
    }
  }
}
