import { getPrHubAccountSnapshot } from "../../lib/prHubAccount";
import { createContext } from "react";

/** Queue continuations belong to one mounted queue and one account incarnation. */
export interface PrQueueActionScope {
  readonly assertValid: () => void;
  readonly isValid: () => boolean;
  readonly accountGeneration: string | undefined;
  readonly startWork: () => () => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly getPendingWork: () => number;
}
export class PrQueueActionCancelled extends Error {}
export function isPrQueueActionCancelled(error: unknown): boolean {
  return error instanceof PrQueueActionCancelled;
}
export const PrQueueActionScopeContext = createContext<PrQueueActionScope | undefined>(undefined);

export function createPrQueueActionScope(): PrQueueActionScope & {
  invalidate: () => void;
  activate: () => void;
} {
  const account = getPrHubAccountSnapshot();
  let active = true;
  let pending = 0;
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getPendingWork: () => pending,
    startWork: () => {
      pending += 1;
      listeners.forEach((listener) => listener());
      let finished = false;
      return () => {
        if (finished) return;
        finished = true;
        pending -= 1;
        listeners.forEach((listener) => listener());
      };
    },
    accountGeneration: account.generation,
    isValid: () => active && account === getPrHubAccountSnapshot(),
    activate: () => {
      active = true;
    },
    invalidate: () => {
      active = false;
    },
    assertValid: () => {
      if (!active || account !== getPrHubAccountSnapshot())
        throw new PrQueueActionCancelled("The pull request action is no longer active.");
    },
  };
}
