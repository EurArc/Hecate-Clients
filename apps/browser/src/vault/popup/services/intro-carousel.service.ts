import { Injectable } from "@angular/core";
import { filter, firstValueFrom, map, Observable } from "rxjs";

import {
  GlobalState,
  KeyDefinition,
  StateProvider,
  VAULT_BROWSER_INTRO_CAROUSEL,
} from "@bitwarden/common/platform/state";

const INTRO_CAROUSEL = new KeyDefinition<boolean>(
  VAULT_BROWSER_INTRO_CAROUSEL,
  "introCarouselDismissed",
  {
    deserializer: (dismissed) => dismissed,
  },
);

@Injectable({
  providedIn: "root",
})
export class IntroCarouselService {
  private introCarouselState: GlobalState<boolean> = this.stateProvider.getGlobal(INTRO_CAROUSEL);

  readonly introCarouselState$: Observable<boolean> = this.introCarouselState.state$.pipe(
    map((x) => x ?? false),
  );

  constructor(private stateProvider: StateProvider) {}

  async setIntroCarouselDismissed(): Promise<void> {
    await this.introCarouselState.update(() => true);
    // The storage event can arrive after the write. Without this wait, the route guard
    // still reads the old value and sends the user back to the introduction.
    await firstValueFrom(this.introCarouselState$.pipe(filter((dismissed) => dismissed)));
  }
}
