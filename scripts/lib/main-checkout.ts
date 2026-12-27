// oxlint-disable-next-line effecttsgo/node-builtin-import -- Build configs resolve the checkout before an Effect runtime exists.
import * as NodeChildProcess from "node:child_process";

/** The repository's main checkout, also when a worktree builds. Empty without Git. */
export function resolveMainCheckout(repoRoot: string): string {
  try {
    const worktrees = NodeChildProcess.execFileSync("git", ["worktree", "list", "--porcelain"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: "pipe",
    });
    return /^worktree (.+)$/m.exec(worktrees)?.[1] ?? "";
  } catch {
    return "";
  }
}
