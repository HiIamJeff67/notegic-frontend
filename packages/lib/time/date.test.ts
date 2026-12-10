import { toDate, toNullableDate } from "@lib/time/date";

describe("date conversions", () => {
  it("converts a missing time to the epoch", () => {
    expect(toDate("2026-01-02T03:04:05.000Z").toISOString()).toBe(
      "2026-01-02T03:04:05.000Z"
    );
    expect(toDate(null).getTime()).toBe(0);
  });

  it("keeps a missing time as null", () => {
    expect(toNullableDate("2026-01-02T03:04:05.000Z")?.toISOString()).toBe(
      "2026-01-02T03:04:05.000Z"
    );
    expect(toNullableDate(null)).toBeNull();
  });
});
