import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { RouterModule } from "@angular/router";
import { combineLatest, switchMap } from "rxjs";

import { ProviderPortalLogo } from "@bitwarden/assets/svg";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { ProviderService } from "@bitwarden/common/provider/abstractions/provider.service";

import { WebLayoutModule } from "../../layouts/web-layout.module";
import { SharedModule } from "../../shared";

import { injectProviderId } from "./provider.service";

@Component({
  selector: "hecate-provider-layout",
  template: `
    <app-layout>
      <app-side-nav variant="secondary">
        <bit-nav-logo [openIcon]="logo" route="." [label]="'providerPortal' | i18n"></bit-nav-logo>
        @if (provider(); as current) {
          <bit-nav-item
            icon="bwi-business"
            [text]="'clients' | i18n"
            route="clients"
          ></bit-nav-item>
          @if (current.isProviderAdmin) {
            <bit-nav-item icon="bwi-users" [text]="'people' | i18n" route="people"></bit-nav-item>
            <bit-nav-item icon="bwi-file-text" [text]="'eventLogs' | i18n" route="events">
            </bit-nav-item>
            <bit-nav-item icon="bwi-cog" [text]="'settings' | i18n" route="settings"></bit-nav-item>
          }
        }
      </app-side-nav>
      @if (provider()?.enabled === false) {
        <bit-callout type="warning">{{ "providerIsDisabled" | i18n }}</bit-callout>
      }
      <router-outlet></router-outlet>
    </app-layout>
  `,
  imports: [SharedModule, RouterModule, WebLayoutModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProviderLayoutComponent {
  protected readonly logo = ProviderPortalLogo;
  private readonly providerService = inject(ProviderService);
  protected readonly provider = toSignal(
    combineLatest([
      toObservable(injectProviderId()),
      inject(AccountService).activeAccount$.pipe(getUserId),
    ]).pipe(switchMap(([id, userId]) => this.providerService.get$(id, userId))),
  );
}
