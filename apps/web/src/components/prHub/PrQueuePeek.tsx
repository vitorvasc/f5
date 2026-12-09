import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CircleSlashIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  GitMergeIcon,
  Maximize2Icon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareArrowOutUpRightIcon,
  XIcon,
} from "lucide-react";
import type { PrHubThreadLink, ThreadId, TrackedPullRequest } from "@t3tools/contracts";

import { prHubDetailQueryOptions } from "../../lib/prHubReactQuery";
import { formatAbsoluteTimeLabel, formatRelativeTimeLabel } from "../../lib/relativeTime";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { Skeleton } from "../ui/skeleton";
import { PrMarkdown } from "./PrMarkdown";
import type { PrQueueActionState } from "./PrQueueActions";
import type { PrQueueTab } from "./prQueueSearch";
import { PrThreadChip } from "./PrQueueTable";
import { PrStatusChecklist } from "./PrStatusChecklist";
import { usePrMarkSeen } from "./usePrMarkSeen";

/** How long a row must stay selected before its description is fetched. */
const DETAIL_DWELL_MS = 250;

function useDwell(key: string, delay: number): boolean {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(key), delay);
    return () => window.clearTimeout(timer);
  }, [key, delay]);
  return settled === key;
}

/**
 * The side panel for the selected row: enough to decide and act without leaving the
 * queue. The full conversation, files and threads live on the pull request page.
 */
export function PrQueuePeek({
  pr,
  links,
  actions,
  now,
  onClose,
  onOpenPage,
  onOpenThread,
}: {
  pr: TrackedPullRequest;
  links: readonly PrHubThreadLink[] | undefined;
  actions: PrQueueActionState;
  now: number;
  onClose: () => void;
  /** Opens the pull request page, on a tab and with the reviewer editor open when asked. */
  onOpenPage: (tab?: PrQueueTab, editReviewers?: boolean) => void;
  onOpenThread: (threadId: ThreadId) => void;
}) {
  usePrMarkSeen(pr);
  const dwelled = useDwell(pr.key, DETAIL_DWELL_MS);
  const detail = useQuery({ ...prHubDetailQueryOptions(pr.key), enabled: dwelled });
  const { flags } = actions;
  const icons: Record<string, ComponentType> = {
    open: Maximize2Icon,
    snooze: PauseIcon,
    unsnooze: PlayIcon,
    merge: GitMergeIcon,
    forge: ExternalLinkIcon,
    open_in_f5: SquareArrowOutUpRightIcon,
    close: CircleSlashIcon,
    reopen: RotateCcwIcon,
    restore: ArchiveRestoreIcon,
    ignore: ArchiveIcon,
  };
  const body = detail.data?.detail.body.trim();
  // The excerpt fades out only when the description is longer than the space it gets.
  const excerptRef = useRef<HTMLDivElement | null>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const element = excerptRef.current;
    if (!element) return;
    const measure = () => setClipped(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [body]);
  const reference = `${pr.repository.nameWithOwner}#${pr.number}`;

  return (
    <aside
      aria-label={`Pull request ${reference}`}
      className="flex w-100 shrink-0 flex-col border-l border-border bg-background"
    >
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs text-muted-foreground">{reference}</span>
              {pr.state === "merged" ? <Badge variant="secondary">Merged</Badge> : null}
              {pr.state === "closed" ? <Badge variant="secondary">Closed</Badge> : null}
              {pr.isDraft ? <Badge variant="outline">Draft</Badge> : null}
              {flags.isSnoozed ? <Badge variant="secondary">Snoozed</Badge> : null}
              {flags.isIgnored ? <Badge variant="secondary">Ignored</Badge> : null}
            </div>
            <h2 className="text-sm font-semibold leading-snug text-foreground">{pr.title}</h2>
            <p className="truncate text-xs text-muted-foreground">
              {pr.author ? `${pr.author} · ` : ""}
              <span title={formatAbsoluteTimeLabel(pr.updatedAt)}>
                updated {formatRelativeTimeLabel(pr.updatedAt, now)}
              </span>
              {pr.headRefName && pr.baseRefName ? (
                <span className="font-mono">
                  {" "}
                  · {pr.headRefName} → {pr.baseRefName}
                </span>
              ) : null}
            </p>
          </div>
          <Button size="icon-xs" variant="ghost" aria-label="Close peek" onClick={onClose}>
            <XIcon />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {actions.descriptors
            .filter((item) => item.group === "header")
            .map((item) => {
              const Icon = icons[item.id];
              return (
                <Button
                  key={item.id}
                  size="sm"
                  variant={item.id === "primary" ? "default" : "outline"}
                  disabled={item.disabled}
                  onClick={() => actions.dispatch(item.command)}
                >
                  {Icon ? <Icon /> : null}
                  {item.label}
                  {item.id === "open" ? <Kbd>↵</Kbd> : null}
                </Button>
              );
            })}
          <Menu>
            <MenuTrigger
              render={<Button aria-label="More actions" size="icon-sm" variant="outline" />}
            >
              <EllipsisIcon aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-48">
              {actions.descriptors
                .filter((item) => item.group === "overflow")
                .map((item) => {
                  const Icon = icons[item.id];
                  return (
                    <MenuItem
                      key={item.id}
                      disabled={item.disabled}
                      variant={item.destructive ? "destructive" : "default"}
                      onClick={() => actions.dispatch(item.command)}
                    >
                      {Icon ? <Icon /> : null} {item.label}
                    </MenuItem>
                  );
                })}
            </MenuPopup>
          </Menu>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-3">
        {pr.state === "open" ? (
          <PrStatusChecklist
            pr={pr}
            onAction={(kind) => {
              if (kind === "update_branch" || kind === "resolve_conflicts" || kind === "fix_ci")
                actions.run(kind);
              else if (kind === "rerun_checks") actions.run("rerun_checks");
              else if (kind === "view_checks") onOpenPage("checks");
              else if (kind === "view_threads") onOpenPage("threads");
              else onOpenPage("overview", true);
            }}
          />
        ) : null}

        {links && links.length > 0 ? (
          <section aria-label="Linked threads" className="flex flex-col gap-1.5">
            <h3 className="text-2xs uppercase tracking-wide text-muted-foreground">
              Linked threads
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {links.map((link) => (
                <PrThreadChip key={link.threadId} link={link} onOpen={onOpenThread} />
              ))}
            </div>
          </section>
        ) : null}

        {pr.labels.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {pr.labels.map((label) => (
              <Badge key={label} variant="outline" size="sm">
                {label}
              </Badge>
            ))}
          </div>
        ) : null}

        <section aria-label="Description" className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-2xs uppercase tracking-wide text-muted-foreground">Description</h3>
          {detail.data ? (
            body ? (
              <div ref={excerptRef} className="relative max-h-72 overflow-hidden text-sm">
                <PrMarkdown body={body} host={pr.host} provider={pr.provider} />
                {clipped ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-background to-transparent"
                  />
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No description.</p>
            )
          ) : detail.isError ? (
            <p className="text-xs text-muted-foreground">
              The description could not be loaded.{" "}
              <button type="button" className="underline" onClick={() => void detail.refetch()}>
                Retry
              </button>
            </p>
          ) : (
            <div className="flex flex-col gap-1.5" aria-hidden="true">
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          )}
          {body ? (
            <Button size="xs" variant="ghost" className="self-start" onClick={() => onOpenPage()}>
              Read the full pull request
            </Button>
          ) : null}
        </section>
      </div>
    </aside>
  );
}
