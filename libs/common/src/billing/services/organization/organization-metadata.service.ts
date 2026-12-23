import { Observable, of } from "rxjs";

import { OrganizationId } from "../../../types/guid";
import { OrganizationMetadataServiceAbstraction } from "../../abstractions/organization-metadata.service.abstraction";
import { OrganizationBillingMetadataResponse } from "../../models/response/organization-billing-metadata.response";

/** Hecate has no plans, so there are no booked seats that a server could report. */
export class DefaultOrganizationMetadataService implements OrganizationMetadataServiceAbstraction {
  private readonly noLimits = new OrganizationBillingMetadataResponse({
    IsOnSecretsManagerStandalone: false,
    OrganizationOccupiedSeats: 0,
  });

  refreshMetadataCache = () => {};

  getOrganizationMetadata$(
    _orgId: OrganizationId,
  ): Observable<OrganizationBillingMetadataResponse> {
    return of(this.noLimits);
  }
}
