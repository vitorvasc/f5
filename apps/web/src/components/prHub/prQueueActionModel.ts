import type {
  ContextMenuItem,
  PrHubAdvisory,
  ThreadId,
  TrackedPullRequest,
} from "@t3tools/contracts";
import { prQuickActions } from "../../lib/prQuickActions";
import { isPrSnoozed } from "./prHubPresentation";
import { resolvePrF5RunKind, type PrF5Intent } from "./prF5Thread";
import { prPageActionAvailability, prRowPrimaryAction, type PrRowActionKind } from "./prQueueModel";

export type PrQueueCommand = {
  readonly kind:
    | PrRowActionKind
    | "open"
    | "open_in_f5"
    | "snooze"
    | "unsnooze"
    | "ignore"
    | "restore"
    | "forge"
    | "close"
    | "reopen";
  readonly threadId?: ThreadId;
  readonly intent?: PrF5Intent | null;
};
export interface PrQueueActionDescriptor {
  readonly id: string;
  readonly label: string;
  readonly group: "header" | "overflow";
  readonly disabled: boolean;
  readonly destructive: boolean;
  readonly command: PrQueueCommand;
}

export function prQueueActionModel(
  pr: TrackedPullRequest,
  advisory: PrHubAdvisory | undefined,
  runningThreadId: ThreadId | null,
  transient: { isOpeningInF5?: boolean; isIgnoring?: boolean } = {},
): PrQueueActionDescriptor[] {
  const primary = prRowPrimaryAction(pr, { runningThreadId });
  const quick = prQuickActions(pr);
  const result: PrQueueActionDescriptor[] = [];
  const add = (
    id: string,
    label: string,
    group: "header" | "overflow",
    command: PrQueueCommand,
    disabled = false,
    destructive = false,
  ) => result.push({ id, label, group, command, disabled, destructive });
  if (primary)
    add(
      "primary",
      primary.label,
      "header",
      {
        kind: primary.kind,
        ...(primary.threadId ? { threadId: primary.threadId } : {}),
        ...(primary.kind === "fix_ci"
          ? { intent: "investigation" as const }
          : primary.kind === "resolve_conflicts" || primary.kind === "address_feedback"
            ? { intent: resolvePrF5RunKind(pr, advisory) }
            : {}),
      },
      Boolean(transient.isOpeningInF5),
    );
  add("open", "Open", "header", { kind: "open" });
  if (pr.state === "open" && !pr.ignoredAt) {
    const kind = isPrSnoozed(pr) ? "unsnooze" : "snooze";
    add(kind, kind === "snooze" ? "Snooze" : "Unsnooze", "header", { kind });
  }
  if (prPageActionAvailability(pr).canMerge && primary?.kind !== "merge")
    add("merge", "Merge…", "overflow", { kind: "merge" });
  add("forge", pr.provider === "github" ? "Open on GitHub" : "Open on the forge", "overflow", {
    kind: "forge",
  });
  if (pr.state === "open")
    add(
      "open_in_f5",
      "Open in F5",
      "overflow",
      { kind: "open_in_f5" },
      Boolean(transient.isOpeningInF5),
    );
  if (quick.includes("close")) add("close", "Close…", "overflow", { kind: "close" });
  if (quick.includes("reopen")) add("reopen", "Reopen…", "overflow", { kind: "reopen" });
  if (pr.ignoredAt) add("restore", "Restore to the queue", "overflow", { kind: "restore" });
  else if (pr.state === "open")
    add("ignore", "Ignore", "overflow", { kind: "ignore" }, Boolean(transient.isIgnoring), true);
  return result;
}

export function samePrQueueCommand(a: PrQueueCommand, b: PrQueueCommand): boolean {
  return a.kind === b.kind && a.threadId === b.threadId && a.intent === b.intent;
}

export function prQueueContextMenuItems(
  actions: readonly PrQueueActionDescriptor[],
): ContextMenuItem[] {
  return actions.map((action, index) => ({
    id: action.id,
    label: action.label,
    ...(action.disabled ? { disabled: true } : {}),
    ...(action.destructive ? { destructive: true } : {}),
    ...((action.group === "overflow" && actions[index - 1]?.group === "header") ||
    action.destructive
      ? { separatorBefore: true }
      : {}),
  }));
}
