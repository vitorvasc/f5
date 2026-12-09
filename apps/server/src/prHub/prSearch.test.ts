import type { TrackedPullRequest } from "@t3tools/contracts";
import { expect, it } from "vitest";
import { prSearchPredicate } from "./prSearch.ts";

it("matches exact owners and namespaces independently of title and author", () => {
  const pr = {
    title: "owner:other org:",
    author: "other",
    number: 1,
    repository: { owner: "octo", repo: "repo", nameWithOwner: "octo/repo" },
  } as TrackedPullRequest;
  for (const query of ["org:OCTO", "-org:other", "org:octo author:other", "org:octo other"])
    expect(prSearchPredicate(query, null)(pr)).toBe(true);
  for (const query of ["org:oct", "org:other", "-org:octo", "org:unknown", "org:octo missing"])
    expect(prSearchPredicate(query, null)(pr)).toBe(false);
  expect(prSearchPredicate("org:", null)(pr)).toBe(true);
  expect(prSearchPredicate("owner:other", null)(pr)).toBe(true);
  expect(prSearchPredicate("owner:octo", null)(pr)).toBe(false);
  for (const owner of ["group/subgroup", "acme/Customer Payments"]) {
    const nested = { ...pr, repository: { ...pr.repository, owner } };
    expect(prSearchPredicate('org:"' + owner.toUpperCase() + '"', null)(nested)).toBe(true);
    expect(prSearchPredicate("org:" + owner.split("/")[0], null)(nested)).toBe(false);
  }
});
