import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import { isTriagePrompt } from "@t3tools/shared/triagePrompt";
import { useGT } from "gt-react";
import { ListTreeIcon } from "lucide-react";
import { useState } from "react";

import { useComposerDraftStore, type DraftId } from "~/composerDraftStore";
import { draftGreeting, useGreetingName } from "~/draftGreeting";
import { useScratchProject } from "~/hooks/useScratchProject";
import { useProject } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { TriageDraftHero } from "./TriageDraftHero";

const WORD_DELAY_MS = 80;

export function DraftHeroHeadline({
  draftId,
  activeProjectRef,
}: {
  readonly draftId: DraftId | null;
  readonly activeProjectRef: ScopedProjectRef | null;
}) {
  const gt = useGT();
  const { environments } = useEnvironments();
  const { scratchWorkspaceRootFor } = useScratchProject();
  const activeProject = useProject(activeProjectRef);
  // A boolean, so typing in a draft does not re-render the hero.
  const isTriageDraftPrompt = useComposerDraftStore((store) =>
    draftId ? isTriagePrompt(store.getComposerDraft(draftId)?.prompt ?? "") : false,
  );
  const groupName = useComposerDraftStore((store) =>
    draftId ? (store.getDraftSession(draftId)?.group?.name ?? null) : null,
  );
  const environment = environments.find(
    (entry) => entry.environmentId === activeProjectRef?.environmentId,
  );
  // A machine with Thread groups off starts the thread ungrouped, so the draft names no group.
  const sendsToGroup = environment?.serverConfig?.settings.threadGroupsEnabled === true;

  if (
    isTriageDraftPrompt &&
    activeProject &&
    isScratchProject(activeProject, scratchWorkspaceRootFor(activeProject.environmentId))
  ) {
    return (
      <TriageDraftHero
        machineLabel={environment?.label ?? null}
        serverVersion={environment?.serverConfig?.environment.serverVersion ?? null}
        connected={environment?.connection.phase === "connected"}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
      <DraftGreeting key={draftId} seed={draftId ?? ""} />
      {groupName === null || !sendsToGroup ? null : (
        <p className="mt-2 flex max-w-full items-center justify-center gap-1.5 text-muted-foreground text-sm">
          <ListTreeIcon aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{gt`In group ${{ name: groupName }}`}</span>
        </p>
      )}
    </div>
  );
}

function DraftGreeting({ seed }: { readonly seed: string }) {
  const [name] = useGreetingName();
  // Read once: a greeting that changes while someone thinks would pull their eye.
  const [hour] = useState(() => new Date().getHours());
  const greeting = draftGreeting(seed, hour, name);
  const words = greeting.split(" ").map((word, index) => ({
    id: `${index}:${word}`,
    text: index === 0 ? word : ` ${word}`,
    delayMs: index * WORD_DELAY_MS,
  }));
  return (
    <h1
      data-draft-greeting=""
      aria-label={greeting}
      className="max-w-full text-balance text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl"
    >
      {words.map((word) => (
        <span
          key={word.id}
          aria-hidden="true"
          className="relative transition-[opacity,top] duration-700 ease-out starting:top-4 starting:opacity-0 top-0 motion-reduce:transition-none"
          style={{ transitionDelay: `${word.delayMs}ms` }}
        >
          {word.text}
        </span>
      ))}
    </h1>
  );
}
