import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2TurnItem } from "@t3tools/contracts/orchestrationV2";
import { T, useGT } from "gt-react";
import { MessageCircleQuestionMarkIcon, ReplyIcon } from "lucide-react";

import { useComposerDraftStore } from "~/composerDraftStore";
import { useComposerHandleContext } from "~/composerHandleContext";
import { carryDisplacedCustomAnswerIntoPrompt } from "~/pendingUserInput";
import { textDirection } from "~/textDirection";

import ChatMarkdown from "../ChatMarkdown";
import { Button } from "../ui/button";

type Item = Extract<OrchestrationV2TurnItem, { type: "user_input_request" }>;

/**
 * A captain's question that closed without an answer. Picking a choice only writes it in the
 * message box, in the words a sent answer has, so the captain knows what it answers.
 */
export function ClosedQuestion({
  item,
  threadRef,
  cwd,
}: {
  readonly item: Item;
  readonly threadRef: ScopedThreadRef | null;
  readonly cwd: string | undefined;
}) {
  const gt = useGT();
  const composer = useComposerHandleContext();
  // Adds below whatever is already written, never over it.
  const write = (text: string, end = "") => {
    if (threadRef === null) return;
    const store = useComposerDraftStore.getState();
    const prompt = store.getComposerDraft(threadRef)?.prompt ?? "";
    store.setPrompt(threadRef, `${carryDisplacedCustomAnswerIntoPrompt(prompt, text)}${end}`);
    // The editor takes the new text on its next render.
    window.requestAnimationFrame(() => composer?.current?.focusAtEnd());
  };
  return (
    <div className="my-1 flex flex-col items-start gap-1.5 border-s-2 border-border ps-3 text-sm text-muted-foreground">
      <span className="flex select-none items-center gap-1.5 text-xs">
        <MessageCircleQuestionMarkIcon aria-hidden className="size-3.5" />
        <T>Closed question</T>
      </span>
      {item.questions.map((question) => (
        <div key={question.id} className="flex max-w-full flex-col items-start gap-1.5">
          <ChatMarkdown
            text={question.question}
            cwd={cwd}
            threadRef={threadRef ?? undefined}
            lineBreaks
            className="max-w-full text-muted-foreground wrap-anywhere"
          />
          <div className="flex max-w-full flex-wrap gap-1.5">
            {question.options.length === 0 ? (
              <Button
                variant="ghost-muted"
                size="xs"
                onClick={() => write(question.question, "\n")}
              >
                <ReplyIcon aria-hidden />
                <T>Reply</T>
              </Button>
            ) : (
              question.options.map((option) => (
                <Button
                  key={option.value ?? option.label}
                  variant="outline"
                  size="xs-multiline"
                  className="max-w-full shrink text-start"
                  dir={textDirection(option.label)}
                  aria-label={gt`Add to your message: ${{ choice: option.label }}`}
                  onClick={() => write(`${question.question}\n${option.label}`)}
                >
                  {option.label}
                </Button>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
