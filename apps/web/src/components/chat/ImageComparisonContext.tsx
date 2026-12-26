import { createContext, useState, type ComponentProps, type ReactNode } from "react";
import type { RegionComment } from "../files/RegionComment";

type CommentTarget = Omit<ComponentProps<typeof RegionComment>, "path" | "close">;

export const ImageComparisonContext = createContext<{
  before: File | null;
  pin: (file: File | null) => void;
  comment: CommentTarget | undefined;
} | null>(null);

export function ImageComparisonProvider({
  threadKey,
  comment,
  children,
}: {
  threadKey: string;
  comment: CommentTarget | undefined;
  children: ReactNode;
}) {
  // A snapshot survives expiring asset URLs and a file being overwritten in the next turn.
  const [snapshot, setSnapshot] = useState<{ threadKey: string; file: File } | null>(null);
  if (snapshot && snapshot.threadKey !== threadKey) setSnapshot(null);
  const pin = (file: File | null) => setSnapshot(file ? { threadKey, file } : null);
  return (
    <ImageComparisonContext value={{ before: snapshot?.file ?? null, pin, comment }}>
      {children}
    </ImageComparisonContext>
  );
}
