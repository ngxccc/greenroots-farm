import { describe, expect, it } from "bun:test";
import { redactQueryParamSecret } from "./secret-redaction.util";

describe("secret-redaction.util", () => {
  describe("redactQueryParamSecret", () => {
    // Invariant: INV-GEO-2
    it("strips matching query parameters case-insensitively and removes raw secret occurrences", () => {
      const goongMsg =
        "Request to https://rsapi.goong.io/Place/Detail?API_KEY=secret-goong-123&place_id=p1 failed: secret-goong-123";
      const redactedGoong = redactQueryParamSecret(
        goongMsg,
        "api_key",
        "secret-goong-123",
      );

      expect(redactedGoong).not.toContain("secret-goong-123");
      expect(redactedGoong).toContain("API_KEY=[REDACTED]");
      expect(redactedGoong).toContain("place_id=p1");

      const vietmapMsg =
        "Request to https://maps.vietmap.vn/api/place/v4?apikey=secret-vm-456&refid=r1 failed: secret-vm-456";
      const redactedVietmap = redactQueryParamSecret(
        vietmapMsg,
        "apikey",
        "secret-vm-456",
      );

      expect(redactedVietmap).not.toContain("secret-vm-456");
      expect(redactedVietmap).toContain("apikey=[REDACTED]");
      expect(redactedVietmap).toContain("refid=r1");
    });

    // Invariant: INV-GEO-2
    it("redacts matching query parameters when secret is omitted or empty", () => {
      const raw = "https://rsapi.goong.io/DistanceMatrix?api_key=leak-val&ok=1";

      expect(redactQueryParamSecret(raw, "api_key")).toBe(
        "https://rsapi.goong.io/DistanceMatrix?api_key=[REDACTED]&ok=1",
      );
      expect(redactQueryParamSecret(raw, "api_key", "")).toBe(
        "https://rsapi.goong.io/DistanceMatrix?api_key=[REDACTED]&ok=1",
      );
    });

    it("escapes regex metacharacters in parameter names without over-matching", () => {
      const raw = "https://example.test/api?key.token=secret-1&keyXtoken=keep";
      const redacted = redactQueryParamSecret(raw, "key.token", "secret-1");

      expect(redacted).toBe(
        "https://example.test/api?key.token=[REDACTED]&keyXtoken=keep",
      );
    });

    it("leaves unrelated query parameters and messages intact", () => {
      const raw = "https://example.test/api?vehicle=bike&sources=0";

      expect(redactQueryParamSecret(raw, "api_key", "unused-secret")).toBe(raw);
    });
  });
});
