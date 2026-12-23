import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { ProviderUserAcceptRequest } from "@bitwarden/common/provider/models/request/provider-user-accept.request";

import { SharedModule } from "../../shared";

/** Accepts an invitation to work for a provider. The person is signed in at this point. */
@Component({
  selector: "hecate-accept-provider",
  template: `
    @switch (state()) {
      @case ("working") {
        <bit-icon name="bwi-spinner" class="bwi-spin tw-text-muted" [title]="'loading' | i18n" />
      }
      @case ("accepted") {
        <bit-callout type="success" [title]="'hecateInviteAccepted' | i18n">
          {{ "hecateProviderInviteAcceptedDesc" | i18n }}
        </bit-callout>
      }
      @default {
        <bit-callout type="danger">{{ message() || ("hecateInvalidLink" | i18n) }}</bit-callout>
      }
    }
    <a bitButton routerLink="/" block>{{ "hecateToVault" | i18n }}</a>
  `,
  imports: [SharedModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcceptProviderComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly params = inject(ActivatedRoute).snapshot.queryParams;

  protected readonly state = signal<"working" | "accepted" | "failed">("working");
  protected readonly message = signal("");

  async ngOnInit() {
    const { providerId, providerUserId, token } = this.params;
    try {
      if (!providerId || !providerUserId || !token) {
        throw new Error();
      }
      await this.api.postProviderUserAccept(
        providerId,
        providerUserId,
        new ProviderUserAcceptRequest({ token }),
      );
      this.state.set("accepted");
    } catch (e) {
      this.message.set((e as Error).message);
      this.state.set("failed");
    }
  }
}
