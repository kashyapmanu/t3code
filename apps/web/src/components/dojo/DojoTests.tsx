import { T, useGT } from "gt-react";
import {
  CheckIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  ClockAlertIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  dojoParams,
  formatTestValue,
  parseTestValue,
  resultsByTest,
  type DojoProblem,
  type DojoResult,
  type DojoResultTest,
  type DojoTest,
  type NewDojoTest,
} from "./dojoFiles";

/** Where something went wrong in the code, and the way there. */
function LineButton({
  line,
  onShowLine,
}: {
  readonly line: number;
  readonly onShowLine: (line: number) => void;
}) {
  const gt = useGT();
  return (
    <Button type="button" size="xs" variant="ghost-muted" onClick={() => onShowLine(line)}>
      {gt`Line ${{ line }}`}
    </Button>
  );
}

function StatusIcon({ status }: { readonly status: DojoResultTest["status"] | null }) {
  const gt = useGT();
  switch (status) {
    case "pass":
      return <CheckIcon aria-label={gt`Passed`} className="size-3.5 text-success" />;
    case "fail":
    case "error":
      return <XIcon aria-label={gt`Failed`} className="size-3.5 text-destructive" />;
    case "timeout":
      return <ClockAlertIcon aria-label={gt`Too slow`} className="size-3.5 text-destructive" />;
    default:
      return (
        <CircleDashedIcon aria-label={gt`Not run`} className="size-3.5 text-muted-foreground" />
      );
  }
}

function Detail({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-mono break-all whitespace-pre-wrap">{children}</dd>
    </>
  );
}

function TestRow({
  test,
  result,
  params,
  onShowLine,
  onRemove,
}: {
  readonly test: DojoTest;
  readonly result: DojoResultTest | null;
  readonly params: ReadonlyArray<string>;
  readonly onShowLine: (line: number) => void;
  readonly onRemove: (() => void) | undefined;
}) {
  const gt = useGT();
  const status = result?.status ?? null;
  const failed = status !== null && status !== "pass" && status !== "skipped";
  // Null follows the result, so a test that starts to fail opens by itself.
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? failed;
  const detailsId = useId();
  const input = test.args.map(formatTestValue).join(", ");
  return (
    <li className="border-b border-border/50 last:border-b-0">
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-start outline-none hover:bg-accent focus-visible:bg-accent"
          onClick={() => setChoice(!open)}
        >
          <span className="shrink-0">
            <StatusIcon status={status} />
          </span>
          <span className={cn("shrink-0 max-w-1/2 truncate", !test.name && "font-mono")}>
            {test.name || input}
          </span>
          {test.name ? (
            <span dir="ltr" className="min-w-0 truncate font-mono text-muted-foreground">
              {input}
            </span>
          ) : null}
          {result?.ms === undefined ? null : (
            <span className="ms-auto shrink-0 text-muted-foreground tabular-nums">
              {result.ms < 1 ? gt`<1ms` : gt`${{ ms: result.ms }}ms`}
            </span>
          )}
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground",
              result?.ms === undefined && "ms-auto",
              open && "rotate-90",
            )}
          />
        </button>
        {onRemove ? (
          <span className="pe-1.5">
            <Button
              type="button"
              variant="ghost-destructive"
              size="icon-xs"
              aria-label={gt`Remove test`}
              onClick={onRemove}
            >
              <XIcon className="size-3.5" />
            </Button>
          </span>
        ) : null}
      </div>
      {open ? (
        <dl
          id={detailsId}
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 px-3 ps-8.5 pb-2"
        >
          {test.args.map((value, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- inputs are known by their place
            <Detail key={index} label={params[index] ?? gt`Input`}>
              {formatTestValue(value)}
            </Detail>
          ))}
          <Detail label={gt`Expected`}>{formatTestValue(test.expected)}</Detail>
          {status === "fail" ? (
            <Detail label={gt({ context: "what the code returned" })`Got`}>
              <span className="text-destructive">{formatTestValue(result?.actual)}</span>
            </Detail>
          ) : null}
          {result?.message !== undefined ? (
            <Detail label={gt`Error`}>
              <span className="text-destructive">{result.message}</span>{" "}
              {result.line === undefined ? null : (
                <LineButton line={result.line} onShowLine={onShowLine} />
              )}
            </Detail>
          ) : null}
          {result?.output !== undefined ? (
            <Detail label={gt`Printed`}>{result.output.replace(/\n$/, "")}</Detail>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}

function AddTest({
  params,
  onAdd,
  onClose,
}: {
  readonly params: ReadonlyArray<string>;
  readonly onAdd: (test: NewDojoTest) => Promise<boolean>;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const id = useId();
  const [invalid, setInvalid] = useState<ReadonlySet<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const fields = [...params, gt`Expected`];
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = fields.map((_, index) => parseTestValue(String(form.get(`${index}`) ?? "")));
    setInvalid(new Set(values.flatMap((value, index) => (value === null ? [index] : []))));
    const parsed = values.flatMap((value) => (value === null ? [] : [value.value]));
    if (parsed.length !== fields.length) return;
    const name = String(form.get("name") ?? "").trim();
    setSaving(true);
    const added = await onAdd({
      ...(name === "" ? {} : { name }),
      args: parsed.slice(0, -1),
      expected: parsed.at(-1),
    });
    setSaving(false);
    if (added) onClose();
  };
  return (
    <form
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 border-b border-border/60 px-3 py-2"
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      {fields.map((field, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- fields are known by their place
        <div key={index} className="contents">
          <label htmlFor={`${id}-${index}`} className="text-muted-foreground">
            {field}
          </label>
          <Input
            id={`${id}-${index}`}
            name={`${index}`}
            size="sm"
            dir="ltr"
            autoFocus={index === 0}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid.has(index) || undefined}
          />
        </div>
      ))}
      <label htmlFor={`${id}-name`} className="text-muted-foreground">
        {gt({ context: "label of a field that may stay empty, names a test" })`Name (optional)`}
      </label>
      <Input id={`${id}-name`} name="name" size="sm" autoComplete="off" />
      <div className="col-start-2 flex flex-wrap items-center gap-2">
        <Button type="submit" size="xs" variant="outline" disabled={saving}>
          <T context="button, saves a new test">Add</T>
        </Button>
        <Button type="button" size="xs" variant="ghost-muted" onClick={onClose}>
          <T>Cancel</T>
        </Button>
        {invalid.size > 0 ? (
          <span role="alert" className="text-destructive">
            <T>
              Write values like <code>[1, 2]</code>, <code>"abc"</code> or <code>true</code>.
            </T>
          </span>
        ) : null}
      </div>
    </form>
  );
}

export function DojoTests({
  problem,
  tests,
  result,
  stale,
  canEdit,
  onAdd,
  onShowLine,
  onRemove,
}: {
  readonly problem: DojoProblem;
  readonly tests: ReadonlyArray<DojoTest>;
  readonly result: DojoResult | null;
  /** The code changed since the result. */
  readonly stale: boolean;
  readonly canEdit: boolean;
  readonly onAdd: (test: NewDojoTest) => Promise<boolean>;
  readonly onShowLine: (line: number) => void;
  readonly onRemove: (index: number) => void;
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();
  const [adding, setAdding] = useState(false);
  const params = dojoParams(problem, tests);
  const results = resultsByTest(tests, result);
  const ran = result?.status === "done" && results.some((test) => test !== null);
  const passed = results.filter((test) => test?.status === "pass").length;
  const total = tests.length;
  return (
    <section
      aria-label={gt`Tests`}
      className="flex max-h-1/2 min-h-0 shrink-0 flex-col border-t border-border/60 text-xs"
    >
      <div
        className={cn(
          "flex shrink-0 items-center gap-2 pe-1.5",
          expanded && "border-b border-border/60",
        )}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch px-3 text-start outline-none hover:bg-accent focus-visible:bg-accent"
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={cn("size-3.5 shrink-0 text-muted-foreground", expanded && "rotate-90")}
          />
          <span role="status" className="flex min-w-0 items-center gap-2 font-medium">
            {result?.status === "compile" || result?.status === "error" ? (
              <StatusIcon status="error" />
            ) : null}
            <span className="truncate">
              {total === 0
                ? gt`No tests`
                : ran
                  ? gt`${{ passed }} of ${{ total }} passed`
                  : gt`Tests`}
            </span>
          </span>
          {stale && result !== null ? (
            <span className="min-w-0 truncate text-muted-foreground">
              <T>Code changed since this run</T>
            </span>
          ) : null}
        </button>
        <div className="shrink-0 py-1">
          <Button
            type="button"
            size="xs"
            variant="ghost-muted"
            disabled={!canEdit || adding}
            onClick={() => {
              setExpanded(true);
              setAdding(true);
            }}
          >
            <PlusIcon className="size-3.5" />
            <T>Add test</T>
          </Button>
        </div>
      </div>
      <div id={bodyId} hidden={!expanded} className="min-h-0 overflow-auto">
        {adding ? <AddTest params={params} onAdd={onAdd} onClose={() => setAdding(false)} /> : null}
        {result?.status === "compile" ? (
          <ul role="alert" className="space-y-1 border-b border-border/60 px-3 py-2">
            {result.errors?.map(({ line, message }) => (
              <li key={`${line}:${message}`} className="flex items-start gap-1">
                <LineButton line={line} onShowLine={onShowLine} />
                <span className="min-w-0 flex-1 py-1 break-words text-destructive">{message}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {result?.status === "error" ? (
          <p
            role="alert"
            className="border-b border-border/60 px-3 py-2 whitespace-pre-wrap text-destructive"
          >
            {result.message}
          </p>
        ) : null}
        <ul>
          {tests.map((test, index) => (
            <TestRow
              // Two equal tests show the same thing, so their place only tells them apart.
              // oxlint-disable-next-line react/no-array-index-key -- see above
              key={`${index}:${JSON.stringify(test.args)}`}
              test={test}
              result={results[index] ?? null}
              params={params}
              onShowLine={onShowLine}
              onRemove={canEdit && test.by === "me" ? () => onRemove(index) : undefined}
            />
          ))}
        </ul>
        {total === 0 && !adding ? (
          <p className="px-3 py-3 text-muted-foreground">
            <T>No tests yet. Add your own first.</T>
          </p>
        ) : null}
      </div>
    </section>
  );
}
