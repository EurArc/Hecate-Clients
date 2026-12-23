/** Hecate has no default server, so nothing can be sent before the person has chosen one. */
export class NoServerError extends Error {
  constructor() {
    super("No server is set. Enter the address of your Hecate server first.");
  }
}

export class InsecureUrlNotAllowedError extends Error {
  constructor(url?: string) {
    if (url === undefined) {
      super("Insecure URL not allowed. All URLs must use HTTPS.");
    } else {
      super(`Insecure URL not allowed: ${url}. All URLs must use HTTPS.`);
    }
  }
}
