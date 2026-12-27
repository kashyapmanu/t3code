import type { PullRequestMergeMethod } from "@t3tools/contracts/pullRequest";
import { msg } from "gt-react";

export const PULL_REQUEST_MERGE_METHOD_LABELS: Record<PullRequestMergeMethod, string> = {
  merge: msg("Merge"),
  squash: msg("Squash and merge"),
  rebase: msg("Rebase and merge"),
  "fast-forward": msg("Fast-forward merge"),
};
