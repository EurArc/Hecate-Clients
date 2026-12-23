import { BasePolicyEditDefinition } from "../../admin-console/organizations/policies";

import { AutomaticAppLoginPolicy } from "./automatic-app-login.component";
import { SessionTimeoutPolicy } from "./session-timeout.component";
import {
  ActivateAutofillPolicy,
  BlockClaimedDomainAccountCreationPolicy,
  RemoveExportPolicy,
} from "./toggle-policies";

/** Enterprise policies written for Hecate. `CoreModule` adds them to the upstream list. */
export const hecatePolicyEditRegister: BasePolicyEditDefinition[] = [
  new SessionTimeoutPolicy(),
  new BlockClaimedDomainAccountCreationPolicy(),
  new RemoveExportPolicy(),
  new ActivateAutofillPolicy(),
  new AutomaticAppLoginPolicy(),
];
