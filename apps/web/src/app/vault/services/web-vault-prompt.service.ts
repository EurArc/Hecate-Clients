import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { CoachmarkService, VaultItemsTransferService } from "@bitwarden/vault";

import { WebVaultExtensionPromptService } from "./web-vault-extension-prompt.service";
import { WelcomeDialogService } from "./welcome-dialog.service";

@Injectable()
export class WebVaultPromptService {
  private vaultItemTransferService = inject(VaultItemsTransferService);
  private accountService = inject(AccountService);
  private configService = inject(ConfigService);
  private webVaultExtensionPromptService = inject(WebVaultExtensionPromptService);
  private welcomeDialogService = inject(WelcomeDialogService);
  private coachmarkService = inject(CoachmarkService);

  /**
   * Conditionally initiates prompts for users.
   * All logic for users should be handled within this method to avoid
   * the user seeing multiple onboarding prompts at different times.
   */
  async conditionallyPromptUser() {
    const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));

    await this.vaultItemTransferService.enforceOrganizationDataOwnership(userId);

    const serverSettings = await firstValueFrom(this.configService.serverSettings$);
    if (serverSettings?.suppressOnboardingInterstitials) {
      return;
    }

    // Tour steps navigate between pages, which re-runs this on every return to the vault. Opening
    // a prompt then would stack it behind the tour.
    if (this.coachmarkService.isRunning()) {
      return;
    }

    if (await this.welcomeDialogService.conditionallyShowWelcomeDialog()) {
      return;
    }

    await this.webVaultExtensionPromptService.conditionallyPromptUserForExtension(userId);
  }
}
