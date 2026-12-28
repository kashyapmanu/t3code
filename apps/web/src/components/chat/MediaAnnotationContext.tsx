import { createContext } from "react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { DraftId } from "~/composerDraftStore";
import type { SendAnnotation } from "../files/RegionComment";

export interface MediaAnnotationDestination {
  readonly target: ScopedThreadRef | DraftId;
  readonly environmentId: EnvironmentId;
  readonly onSend?: SendAnnotation | undefined;
}

export const MediaAnnotationContext = createContext<MediaAnnotationDestination | null>(null);
