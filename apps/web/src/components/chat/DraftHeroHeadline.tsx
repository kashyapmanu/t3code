import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import { isTriagePrompt } from "@t3tools/shared/triagePrompt";
import { useGT } from "gt-react";
import { LayersIcon } from "lucide-react";
import { useState } from "react";

import { useComposerDraftStore, type DraftId } from "~/composerDraftStore";
import { draftGreeting, useGreetingName } from "~/draftGreeting";
import { useScratchProject } from "~/hooks/useScratchProject";
import { useProject } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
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
  const draftGroup = useComposerDraftStore((store) =>
    draftId ? (store.getDraftSession(draftId)?.group ?? null) : null,
  );
  const environment = environments.find(
    (entry) => entry.environmentId === activeProjectRef?.environmentId,
  );
  // A machine with Thread groups off starts the thread ungrouped, so the draft names no group.
  const sendsToGroup = environment?.serverConfig?.settings.threadGroupsEnabled === true;
  const groupLabel = draftGroup && sendsToGroup ? gt`In group ${{ name: draftGroup.name }}` : null;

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
      {draftGroup && groupLabel ? (
        <p className="mb-3 flex max-w-full items-center gap-2 text-sm font-medium text-secondary-label">
          <span className="sr-only">{groupLabel}</span>
          <span aria-hidden className="flex min-w-0 items-center gap-1.5">
            {draftGroup.icon ? (
              <ThreadGroupIcon group={draftGroup} className="size-4 shrink-0" />
            ) : (
              <LayersIcon className="size-4 shrink-0" />
            )}
            <SharedTooltipTrigger
              render={<span className="pointer-events-auto truncate" dir="auto" />}
              label={groupLabel}
            >
              {draftGroup.name}
            </SharedTooltipTrigger>
          </span>
        </p>
      ) : null}
      <DraftGreeting key={draftId} seed={draftId ?? ""} />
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
