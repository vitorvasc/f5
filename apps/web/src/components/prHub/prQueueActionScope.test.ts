import { afterEach, expect, it } from "vitest";
import { setPrHubAccount } from "../../lib/prHubAccount";
import { createPrQueueActionScope, isPrQueueActionCancelled } from "./prQueueActionScope";

afterEach(() => setPrHubAccount(undefined));

it("invalidates even when a replacement account has the same PR keys", () => {
  setPrHubAccount({ host: "github.com", viewerId: 1, generation: "one" });
  const scope = createPrQueueActionScope();
  expect(scope.isValid()).toBe(true);
  setPrHubAccount({ host: "github.com", viewerId: 2, generation: "two" });
  expect(scope.isValid()).toBe(false);
  try {
    scope.assertValid();
  } catch (error) {
    expect(isPrQueueActionCancelled(error)).toBe(true);
  }
  expect(scope.accountGeneration).toBe("one");
});

it("tracks sent work independently of dialog lifetime and finishes it once", () => {
  const scope = createPrQueueActionScope();
  const finish = scope.startWork();
  scope.invalidate();
  expect(scope.getPendingWork()).toBe(1);
  expect(scope.isValid()).toBe(false);
  finish();
  finish();
  expect(scope.getPendingWork()).toBe(0);
});

it("supports Strict Mode effect cleanup and setup without changing its account", () => {
  const scope = createPrQueueActionScope();
  scope.invalidate();
  scope.activate();
  expect(scope.isValid()).toBe(true);
});
