import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type {
  PrHubAdvisory,
  PullRequestKey,
  ThreadId,
  TrackedPullRequest,
} from "@t3tools/contracts";

import { prQuickActions } from "../../lib/prQuickActions";
import { getPrHubAccountSnapshot } from "../../lib/prHubAccount";
import { toastManager } from "../ui/toast";
import type { PrQueueTab } from "./prQueueSearch";
import { createPrQueueActionScope, PrQueueActionScopeContext } from "./prQueueActionScope";
import { prQueueActionModel, samePrQueueCommand, type PrQueueCommand } from "./prQueueActionModel";
import { PrActionDialogs } from "./PrActionDialogs";
import {
  prPageActionAvailability,
  prRowPrimaryAction,
  type PrRowAction,
  type PrRowActionKind,
} from "./prQueueModel";
import { usePrActions, type PrActionFlags, type PrActionHandlers } from "./usePrActions";

/** A row's next action, or one of the steps every pull request offers. */
export type PrQueueActionKind =
  | PrRowActionKind
  | "primary"
  | "snooze"
  | "ignore"
  | "forge"
  | "close"
  | "rerun_checks"
  | "reopen";

/** An action asked for outside the host: a row button, or a key press. */
export interface PrQueueActionRequest {
  readonly id: number;
  readonly key: PullRequestKey;
  readonly kind: PrQueueActionKind;
  readonly command?: PrQueueCommand;
  readonly account: ReturnType<typeof getPrHubAccountSnapshot>;
}

export interface PrQueueActionState {
  readonly primary: PrRowAction | null;
  readonly flags: PrActionFlags;
  readonly handlers: PrActionHandlers;
  readonly canMerge: boolean;
  readonly canClose: boolean;
  readonly canReopen: boolean;
  readonly isOpeningInF5: boolean;
  readonly run: (kind: PrQueueActionKind) => void;
  readonly descriptors: ReturnType<typeof prQueueActionModel>;
  readonly dispatch: (command: PrQueueCommand) => void;
}

/**
 * Owns the actions of the selected pull request: their state, their confirmation
 * dialogs, and requests from row buttons and the keyboard. One host is mounted for the
 * selection, never one per row; key it by pull request so its state starts fresh.
 */
export function PrQueueActionHost({
  pr,
  advisory,
  runningThreadId,
  request,
  onRequestHandled,
  onBusyChange,
  onTransientChange,
  onOpenPage,
  onLaunch,
  onOpenThread,
  children,
}: {
  pr: TrackedPullRequest;
  advisory: PrHubAdvisory | undefined;
  runningThreadId: ThreadId | null;
  request: PrQueueActionRequest | null;
  onRequestHandled: () => void;
  /** Whether a dialog is open or an action is running; the owner keeps the host mounted. */
  onBusyChange?: ((busy: boolean, requestId: number) => void) | undefined;
  onTransientChange?: (value: { isOpeningInF5: boolean; isIgnoring: boolean }) => void;
  onOpenPage: (key: PullRequestKey, tab?: PrQueueTab) => void;
  onLaunch?: (command: PrQueueCommand | PrQueueActionKind) => void;
  onOpenThread: (threadId: ThreadId) => void;
  children?: ((state: PrQueueActionState) => ReactNode) | undefined;
}) {
  const scope = useRef(createPrQueueActionScope()).current;
  const pendingWork = useSyncExternalStore(
    scope.subscribe,
    scope.getPendingWork,
    scope.getPendingWork,
  );
  useEffect(() => {
    scope.activate();
    return () => scope.invalidate();
  }, [scope]);
  const { flags, handlers, dialogProps } = usePrActions(pr, {
    advisory,
    scope,
    onThreadCreated: onOpenThread,
  });
  const primary = prRowPrimaryAction(pr, { runningThreadId });
  const quick = prQuickActions(pr);
  const canMerge = prPageActionAvailability(pr).canMerge;
  const canClose = quick.includes("close");
  const canReopen = quick.includes("reopen");
  const descriptors = prQueueActionModel(pr, advisory, runningThreadId, {
    isOpeningInF5: dialogProps.isOpeningInF5,
    isIgnoring: flags.isIgnoring,
  });
  useEffect(() => {
    onTransientChange?.({ isOpeningInF5: dialogProps.isOpeningInF5, isIgnoring: flags.isIgnoring });
  }, [dialogProps.isOpeningInF5, flags.isIgnoring, onTransientChange]);
  const dispatch = (command: PrQueueCommand) => {
    if (!scope.isValid()) return;
    if (!descriptors.some((item) => !item.disabled && samePrQueueCommand(item.command, command))) {
      toastManager.add({
        type: "info",
        title: "This pull request changed",
        description: "Nothing was done. Open its actions again.",
      });
      return;
    }
    switch (command.kind) {
      case "open":
        onOpenPage?.(pr.key);
        return;
      case "open_in_f5":
        handlers.onOpenInF5();
        return;
      case "unsnooze":
        handlers.onUnsnooze();
        return;
      case "restore":
        handlers.onRestore();
        return;
      default:
        run(command.kind);
    }
  };

  const run = (kind: PrQueueActionKind) => {
    const step = kind === "primary" ? primary?.kind : kind;
    switch (step) {
      case "review":
        onOpenPage(pr.key, "files");
        break;
      case "fix_ci":
        handlers.onFixCi();
        break;
      case "resolve_conflicts":
      case "address_feedback":
        handlers.onRunInF5();
        break;
      case "update_branch":
        handlers.onUpdateBranch();
        break;
      case "merge":
        if (canMerge) handlers.onMerge();
        break;
      case "mark_ready":
        handlers.onMarkReady();
        break;
      case "rerun_checks":
        handlers.onRerunChecks();
        break;
      case "open_thread":
        if (primary?.threadId) onOpenThread(primary.threadId);
        break;
      case "snooze":
        if (!flags.isOpen || flags.isIgnored) break;
        if (flags.isSnoozed) handlers.onUnsnooze();
        else handlers.onSnooze();
        break;
      case "ignore":
        if (flags.isIgnored) handlers.onRestore();
        else if (flags.isOpen) handlers.onIgnore();
        break;
      case "forge":
        handlers.onOpenGitHub();
        break;
      case "close":
        if (canClose) handlers.onClose();
        break;
      case "reopen":
        if (canReopen) handlers.onReopen();
        break;
      default:
        break;
    }
  };

  const busy =
    pendingWork > 0 ||
    dialogProps.pendingAction !== null ||
    dialogProps.isRunning ||
    dialogProps.isOpeningInF5 ||
    dialogProps.isPreparingMerge ||
    flags.isIgnoring ||
    Boolean(dialogProps.candidatePicker);
  const [acknowledged, setAcknowledged] = useState<number | null>(null);
  useEffect(() => {
    if (acknowledged !== null) onBusyChange?.(busy, acknowledged);
  }, [busy, onBusyChange, acknowledged]);
  const handled = useRef<number | null>(null);
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (!request || request.key !== pr.key || handled.current === request.id) return;
    if (request.account !== getPrHubAccountSnapshot() || !scope.isValid()) return;
    handled.current = request.id;
    onRequestHandled();
    if (request.command) dispatch(request.command);
    else runRef.current(request.kind);
    // A second committed render reports idle for commands that retain no work.
    setAcknowledged(request.id);
  }, [request, pr.key, onRequestHandled]);

  return (
    <>
      {children?.({
        primary,
        flags,
        handlers,
        canMerge,
        canClose,
        canReopen,
        isOpeningInF5: dialogProps.isOpeningInF5,
        run: (kind) => {
          if (scope.isValid()) {
            if (onLaunch) onLaunch(kind);
            else run(kind);
          }
        },
        descriptors,
        dispatch: (command) => {
          if (scope.isValid()) {
            if (onLaunch) onLaunch(command);
            else dispatch(command);
          }
        },
      })}
      <PrQueueActionScopeContext value={scope}>
        <PrActionDialogs {...dialogProps} />
      </PrQueueActionScopeContext>
    </>
  );
}
