import { of } from "rxjs";

import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";

import {
  BasePolicyEditDefinition,
  PolicyCategory,
  SimpleTogglePolicyComponent,
} from "../../admin-console/organizations/policies";

export class RemoveExportPolicy extends BasePolicyEditDefinition {
  name = "disableExport";
  description = "disablePersonalVaultExportDescriptionV2";
  descriptionVfo1 = "disablePersonalVaultExportDescriptionVfo1";
  type = PolicyType.DisablePersonalVaultExport;
  category = PolicyCategory.DataControl;
  priority = 40;
  component = SimpleTogglePolicyComponent;
}

export class ActivateAutofillPolicy extends BasePolicyEditDefinition {
  name = "hecateActivateAutofill";
  description = "activateAutofillPolicyDescription";
  type = PolicyType.ActivateAutofill;
  category = PolicyCategory.VaultManagement;
  priority = 30;
  component = SimpleTogglePolicyComponent;
  warningKey = "hecateActivateAutofillWarning";
}

export class BlockClaimedDomainAccountCreationPolicy extends BasePolicyEditDefinition {
  name = "blockClaimedDomainAccountCreation";
  description = "blockClaimedDomainAccountCreationDescV2";
  type = PolicyType.BlockClaimedDomainAccountCreation;
  category = PolicyCategory.Authentication;
  priority = 60;
  component = SimpleTogglePolicyComponent;
  prerequisiteKey = "blockClaimedDomainAccountCreationPrerequisiteV2";

  override display$(organization: Organization) {
    return of(organization.useOrganizationDomains);
  }
}
