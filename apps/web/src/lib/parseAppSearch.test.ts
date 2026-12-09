import { expect, it } from "vitest";
import { parseAppSearch } from "./parseAppSearch";

it("preserves direct owner spellings while retaining the router's other search types", () => {
  for (const owner of ["true", "false", "null", "123", "1e3", "Acme/Customer Payments"]) {
    expect(parseAppSearch("?org=" + encodeURIComponent(owner)).org).toBe(owner);
  }
  expect(parseAppSearch("?org=%22true%22&count=12&enabled=true")).toEqual({
    org: "true",
    count: 12,
    enabled: true,
  });
  expect(parseAppSearch("?count=12")).toEqual({ count: 12 });
});
