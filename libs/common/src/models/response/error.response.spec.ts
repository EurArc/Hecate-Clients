import { ErrorResponse } from "./error.response";

describe("ErrorResponse", () => {
  it("keeps the server's explanation of a rate limit", () => {
    expect(new ErrorResponse({ Message: "Zu viele Anfragen." }, 429).message).toBe(
      "Zu viele Anfragen.",
    );
  });

  it("has a text for a rate limit without explanation", () => {
    expect(new ErrorResponse(null, 429).message).toBe("Rate limit exceeded. Try again later.");
  });
});
