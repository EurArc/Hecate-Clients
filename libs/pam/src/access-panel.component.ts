import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { firstValueFrom } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { CipherId } from "@bitwarden/common/types/guid";
import { RevealedCipherService } from "@bitwarden/common/vault/abstractions/revealed-cipher.service";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import {
  AsyncActionsModule,
  ButtonModule,
  CalloutModule,
  DialogService,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { AccessState, ItemAccess } from "./access";
import { AccessFormDialogComponent } from "./access-form-dialog.component";
import { AccessRequestService } from "./access-request.service";
import { ProtectedItemService } from "./protected-item.service";

/** Shown in the item view of protected items: ask for access, start it, see how long it lasts. */
@Component({
  selector: "hecate-access-panel",
  templateUrl: "access-panel.component.html",
  imports: [AsyncActionsModule, ButtonModule, CalloutModule, DatePipe, I18nPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessPanelComponent {
  readonly cipher = input.required<CipherView>();
  readonly isAdminConsole = input.required<boolean>();

  private readonly accountService = inject(AccountService);
  private readonly requests = inject(AccessRequestService);
  private readonly items = inject(RevealedCipherService) as ProtectedItemService;
  private readonly dialogService = inject(DialogService);

  protected readonly State = AccessState;
  protected readonly access = signal<ItemAccess | null>(null);
  protected readonly failed = signal(false);

  private readonly cipherId = computed(() => this.cipher().id as CipherId);
  private readonly partial = computed(() => this.cipher().partial);

  constructor() {
    // `partial` changes when access starts and when it ends
    effect(() => {
      this.cipherId();
      this.partial();
      untracked(() => {
        void this.load();
      });
    });
    this.requests.changed$.pipe(takeUntilDestroyed()).subscribe(() => void this.load());
  }

  protected readonly request = async () => {
    const access = this.access()!;
    await this.ask({
      title: "hecateRequestAccess",
      confirm: access.requireApproval ? "hecateSendRequest" : "hecateStartAccess",
      textRequired: access.requireApproval,
      duration: {
        max: access.maxDurationMinutes,
        preferred: access.defaultDurationMinutes,
        askStart: access.requireApproval,
      },
      submit: async ({ durationMinutes, startDate, text }) => {
        const created = await this.requests.create({
          cipherId: this.cipherId(),
          durationMinutes,
          startDate,
          reason: text,
        });
        // Approved without a person: the member already said that they want it now
        if (!access.requireApproval && created.status === 1) {
          await this.requests.start(created.id);
        }
      },
    });
  };

  protected readonly extend = async () => {
    const access = this.access()!;
    await this.ask({
      title: "hecateExtendAccess",
      confirm: "hecateExtendAccess",
      textRequired: true,
      duration: {
        max: remainingMinutes(access),
        preferred: Math.min(30, remainingMinutes(access) ?? 30),
        askStart: false,
      },
      submit: ({ durationMinutes, text }) =>
        this.requests.extend(access.requestId!, durationMinutes, text),
    });
  };

  protected readonly start = () => this.requests.start(this.access()!.requestId!);
  protected readonly cancel = () => this.requests.cancel(this.access()!.requestId!);
  protected readonly end = () => this.requests.end(this.access()!.requestId!);
  protected readonly retry = () => this.load();

  protected canExtend(access: ItemAccess) {
    const remaining = remainingMinutes(access);
    return access.allowExtension && (remaining == null || remaining > 0);
  }

  private ask(data: Omit<Parameters<typeof AccessFormDialogComponent.open>[1], "textLabel">) {
    return firstValueFrom(
      AccessFormDialogComponent.open(this.dialogService, {
        ...data,
        textLabel: data.textRequired ? "hecateReason" : "hecateReasonOptional",
      }).closed,
    );
  }

  private async load() {
    const id = this.cipherId();
    const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
    if (!this.partial() && !this.items.isRevealed(userId, id)) {
      this.access.set(null);
      return;
    }
    try {
      const access = await this.items.load(userId, id);
      if (id === this.cipherId()) {
        this.access.set(access);
        this.failed.set(false);
      }
    } catch {
      this.failed.set(true);
    }
  }
}

/** How much longer the rule lets a running access become, or `null` without a limit. */
export function remainingMinutes(access: ItemAccess): number | null {
  if (access.maxDurationMinutes == null || access.startDate == null || access.endDate == null) {
    return null;
  }
  const used = (Date.parse(access.endDate) - Date.parse(access.startDate)) / 60_000;
  return Math.max(0, Math.floor(access.maxDurationMinutes - used));
}
