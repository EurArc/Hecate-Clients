import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { ProviderUserStatusType, ProviderUserType } from "@bitwarden/common/provider/enums";
import { ProviderUserUpdateRequest } from "@bitwarden/common/provider/models/request/provider-user-update.request";
import { ProviderUserUserDetailsResponse } from "@bitwarden/common/provider/models/response/provider-user.response";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { InviteDialogComponent } from "./invite-dialog.component";
import { HecateProviderService, injectProviderId } from "./provider.service";

/** The people who work for the provider. */
@Component({
  selector: "hecate-provider-people",
  templateUrl: "people.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeopleComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly service = inject(HecateProviderService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly providerId = injectProviderId();

  protected readonly Status = ProviderUserStatusType;
  protected readonly Type = ProviderUserType;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly people = signal<ProviderUserUserDetailsResponse[]>([]);

  async ngOnInit() {
    try {
      await this.load();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected async invite() {
    const dialog = InviteDialogComponent.open(this.dialogService, {
      save: (emails, type) => this.service.invite(this.providerId(), emails, type),
    });
    if (await firstValueFrom(dialog.closed)) {
      await this.finish("hecateInvited");
    }
  }

  protected async edit(person: ProviderUserUserDetailsResponse) {
    const dialog = InviteDialogComponent.open(this.dialogService, {
      person: { name: person.name || person.email, type: person.type },
      save: (_, type) =>
        this.api.putProviderUser(
          this.providerId(),
          person.id,
          new ProviderUserUpdateRequest({ type }),
        ),
    });
    if (await firstValueFrom(dialog.closed)) {
      await this.finish("hecateSaved");
    }
  }

  protected async reinvite(person: ProviderUserUserDetailsResponse) {
    await this.api.postProviderUserReinvite(this.providerId(), person.id);
    await this.finish("hecateInvited");
  }

  /** Hands the provider key to the person. The phrase shows whose public key the server sent. */
  protected async confirm(person: ProviderUserUserDetailsResponse) {
    const pending = await this.service.loadPending(person.userId);
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateConfirmPerson" },
      content: {
        key: "hecateConfirmPersonDesc",
        placeholders: [person.email, pending.fingerprint],
      },
      acceptButtonText: { key: "hecateConfirmPerson" },
      type: "info",
    });
    if (confirmed) {
      await this.service.confirm(this.providerId(), person.id, pending.publicKey);
      await this.finish("hecateSaved");
    }
  }

  protected async remove(person: ProviderUserUserDetailsResponse) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateRemovePerson" },
      content: { key: "hecateRemovePersonDesc", placeholders: [person.name || person.email] },
      acceptButtonText: { key: "hecateRemovePerson" },
      type: "warning",
    });
    if (confirmed) {
      await this.api.deleteProviderUser(this.providerId(), person.id);
      await this.finish("hecateSaved");
    }
  }

  private async finish(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
    await this.load();
  }

  private async load() {
    const response = await this.api.getProviderUsers(this.providerId());
    this.people.set(response.data.sort((a, b) => a.email.localeCompare(b.email)));
  }
}
