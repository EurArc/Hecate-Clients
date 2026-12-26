import { CollectionId, OrganizationId } from "../../../types/guid";
import { OrganizationUserType } from "../../enums";
import { PermissionsApi } from "../api/permissions.api";
import { Organization } from "../domain/organization";

import { CollectionAdminView } from "./collection-admin.view";

const END = "2099-01-01T00:00:00Z";

describe("CollectionAdminView.latestExpirationFor", () => {
  function organization(more: Partial<Organization>) {
    return Object.assign(Object.create(Organization.prototype) as Organization, {
      type: OrganizationUserType.User,
      isProviderUser: false,
      permissions: new PermissionsApi(),
      allowAdminAccessToAllCollectionItems: false,
      ...more,
    });
  }

  function folder() {
    const view = new CollectionAdminView({
      id: "folder" as CollectionId,
      organizationId: "org" as OrganizationId,
      name: "Folder",
    });
    return Object.assign(view, { expirationDate: END, assigned: true, manage: true });
  }

  it("is the own end of a member who manages the folder only for a while", () => {
    expect(folder().latestExpirationFor(organization({}))).toBe(END);
  });

  it("is open for people who may manage every folder", () => {
    const owner = organization({
      type: OrganizationUserType.Owner,
      allowAdminAccessToAllCollectionItems: true,
    });
    expect(folder().latestExpirationFor(owner)).toBeNull();
  });

  it("limits owners who have no access to every folder", () => {
    // A folder that somebody manages is not open to them.
    const managed = Object.assign(folder(), { users: [{ manage: true }] });
    const owner = organization({ type: OrganizationUserType.Owner });
    expect(managed.latestExpirationFor(owner)).toBe(END);
  });
});
