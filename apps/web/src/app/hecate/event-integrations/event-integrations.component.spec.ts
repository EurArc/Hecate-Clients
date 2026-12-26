import { TestBed } from "@angular/core/testing";
import { ActivatedRoute } from "@angular/router";
import { mock } from "jest-mock-extended";
import { of } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { mockAccountServiceWith } from "@bitwarden/common/spec";
import { UserId } from "@bitwarden/common/types/guid";
import { DialogService } from "@bitwarden/components";

import { EventIntegrationsComponent } from "./event-integrations.component";

describe("EventIntegrationsComponent", () => {
  const apiService = mock<ApiService>();

  function setup() {
    const organizationService = mock<OrganizationService>();
    organizationService.organizations$.mockReturnValue(
      of([{ id: "org", isAdmin: true } as Organization]),
    );
    TestBed.configureTestingModule({
      imports: [EventIntegrationsComponent],
      providers: [
        { provide: ApiService, useValue: apiService },
        { provide: OrganizationService, useValue: organizationService },
        { provide: AccountService, useValue: mockAccountServiceWith("user" as UserId) },
        { provide: DialogService, useValue: mock<DialogService>() },
        { provide: ActivatedRoute, useValue: { params: of({ organizationId: "org" }) } },
      ],
    }).overrideComponent(EventIntegrationsComponent, { set: { template: "", imports: [] } });
    return TestBed.createComponent(EventIntegrationsComponent).componentInstance;
  }

  it("shows event forwarding when the server knows it", async () => {
    apiService.send.mockResolvedValue([]);
    const component = setup();

    await component.ngOnInit();

    expect(component["canManageEvents"]()).toBe(true);
  });

  it("hides event forwarding when the server doesn't know it", async () => {
    apiService.send.mockRejectedValue(new ErrorResponse(null, 404));
    const component = setup();

    await component.ngOnInit();

    expect(component["canManageEvents"]()).toBe(false);
    expect(component["failed"]()).toBe(false);
  });

  it("reports other failures", async () => {
    const error = new ErrorResponse(null, 500);
    apiService.send.mockRejectedValue(error);
    const component = setup();

    await expect(component.ngOnInit()).rejects.toBe(error);

    expect(component["failed"]()).toBe(true);
  });
});
