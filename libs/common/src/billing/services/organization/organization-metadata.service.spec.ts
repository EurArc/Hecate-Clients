import { firstValueFrom } from "rxjs";

import { OrganizationId } from "../../../types/guid";

import { DefaultOrganizationMetadataService } from "./organization-metadata.service";

describe("DefaultOrganizationMetadataService", () => {
  it("reports no occupied seats, so nothing limits invitations", async () => {
    const metadata = await firstValueFrom(
      new DefaultOrganizationMetadataService().getOrganizationMetadata$("org" as OrganizationId),
    );

    expect(metadata.organizationOccupiedSeats).toBe(0);
    expect(metadata.isOnSecretsManagerStandalone).toBe(false);
  });
});
