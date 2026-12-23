import { firstValueFrom } from "rxjs";

import { FakeStateProvider, mockAccountServiceWith } from "@bitwarden/common/spec";
import { UserId } from "@bitwarden/common/types/guid";

import { IntroCarouselService } from "./intro-carousel.service";

describe("IntroCarouselService", () => {
  let service: IntroCarouselService;

  beforeEach(() => {
    service = new IntroCarouselService(
      new FakeStateProvider(mockAccountServiceWith("user-id" as UserId)),
    );
  });

  it("is not dismissed at first", async () => {
    expect(await firstValueFrom(service.introCarouselState$)).toBe(false);
  });

  it("has published the dismissal when the call resolves", async () => {
    const seen: boolean[] = [];
    service.introCarouselState$.subscribe((dismissed) => seen.push(dismissed));

    await service.setIntroCarouselDismissed();

    expect(seen.at(-1)).toBe(true);
  });
});
