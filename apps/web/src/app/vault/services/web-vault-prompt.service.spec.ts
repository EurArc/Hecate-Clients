import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { BehaviorSubject, of } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { ServerSettings } from "@bitwarden/common/platform/models/domain/server-settings";
import { UserId } from "@bitwarden/common/types/guid";
import { CoachmarkService, VaultItemsTransferService } from "@bitwarden/vault";

import { WebVaultExtensionPromptService } from "./web-vault-extension-prompt.service";
import { WebVaultPromptService } from "./web-vault-prompt.service";
import { WelcomeDialogService } from "./welcome-dialog.service";

describe("WebVaultPromptService", () => {
  const userId = "user-123" as UserId;
  const enforceOrganizationDataOwnership = jest.fn().mockResolvedValue(undefined);
  const conditionallyShowWelcomeDialog = jest.fn();
  const conditionallyPromptUserForExtension = jest.fn().mockResolvedValue(false);
  const tourRunning = signal(false);

  let serverSettings$: BehaviorSubject<ServerSettings | null>;
  let service: WebVaultPromptService;

  beforeEach(() => {
    jest.clearAllMocks();
    conditionallyShowWelcomeDialog.mockResolvedValue(false);
    tourRunning.set(false);
    serverSettings$ = new BehaviorSubject<ServerSettings | null>(new ServerSettings());

    TestBed.configureTestingModule({
      providers: [
        WebVaultPromptService,
        { provide: VaultItemsTransferService, useValue: { enforceOrganizationDataOwnership } },
        { provide: AccountService, useValue: { activeAccount$: of({ id: userId }) } },
        { provide: ConfigService, useValue: { serverSettings$ } },
        {
          provide: WebVaultExtensionPromptService,
          useValue: { conditionallyPromptUserForExtension },
        },
        { provide: WelcomeDialogService, useValue: { conditionallyShowWelcomeDialog } },
        { provide: CoachmarkService, useValue: { isRunning: tourRunning.asReadonly() } },
      ],
    });
    service = TestBed.inject(WebVaultPromptService);
  });

  it("enforces organization data ownership and then offers the extension", async () => {
    await service.conditionallyPromptUser();

    expect(enforceOrganizationDataOwnership).toHaveBeenCalledWith(userId);
    expect(conditionallyPromptUserForExtension).toHaveBeenCalledWith(userId);
  });

  it("does not stack the extension prompt on the welcome dialog", async () => {
    conditionallyShowWelcomeDialog.mockResolvedValue(true);

    await service.conditionallyPromptUser();

    expect(conditionallyPromptUserForExtension).not.toHaveBeenCalled();
  });

  it.each([
    ["the server turns onboarding off", true, false],
    ["a tour is running", false, true],
  ])("only enforces data ownership while %s", async (_name, suppressed, running) => {
    serverSettings$.next(new ServerSettings({ suppressOnboardingInterstitials: suppressed }));
    tourRunning.set(running);

    await service.conditionallyPromptUser();

    expect(enforceOrganizationDataOwnership).toHaveBeenCalledWith(userId);
    expect(conditionallyShowWelcomeDialog).not.toHaveBeenCalled();
    expect(conditionallyPromptUserForExtension).not.toHaveBeenCalled();
  });
});
