import { firstValueFrom } from "rxjs";

import { EnvironmentService } from "@bitwarden/common/platform/abstractions/environment.service";
import { isServerConfigured } from "@bitwarden/common/platform/services/default-environment.service";
import { DialogService } from "@bitwarden/components";

import { SelfHostedEnvConfigDialogComponent } from "../self-hosted-env-config-dialog";

/**
 * Asks for the server address if none is set yet. Hecate has no default server, so this has to
 * happen before the first request of a login or registration.
 *
 * @returns false if the user closed the dialog without choosing a server
 */
export async function ensureServerChosen(
  environmentService: EnvironmentService,
  dialogService: DialogService,
): Promise<boolean> {
  if (isServerConfigured(await firstValueFrom(environmentService.globalEnvironment$))) {
    return true;
  }
  return (await SelfHostedEnvConfigDialogComponent.open(dialogService)) === true;
}
