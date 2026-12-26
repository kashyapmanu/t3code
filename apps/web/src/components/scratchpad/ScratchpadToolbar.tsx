import { T, useGT } from "gt-react";
import {
  BrushCleaningIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  IndentIncreaseIcon,
  MessageSquarePlusIcon,
  Redo2Icon,
  TextSearchIcon,
  Undo2Icon,
  WrapTextIcon,
} from "lucide-react";
import { useState } from "react";

import { useTheme } from "~/hooks/useTheme";
import { formatShortcutLabel } from "~/keybindings";
import { cn } from "~/lib/utils";

import { PierreEntryIcon } from "../chat/PierreEntryIcon";
import { FileSurfaceAction } from "../files/fileSurfaceChrome";
import { SURFACE_SUBHEADER_CLASS } from "../surfaceSubheader";
import { Button } from "../ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
} from "../ui/combobox";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import {
  SCRATCHPAD_LANGUAGES,
  scratchpadLanguage,
  type ScratchpadLanguage,
  type ScratchpadLanguageId,
} from "./scratchpadLanguages";

interface LanguageOption {
  readonly id: ScratchpadLanguageId | null;
  readonly label: string;
  readonly extension: string;
}

function matchesQuery(option: LanguageOption, query: string) {
  const wanted = query.trim().toLowerCase();
  return (
    option.label.toLowerCase().includes(wanted) ||
    option.extension === wanted ||
    (option.id?.startsWith(wanted) ?? false)
  );
}

function LanguagePicker({
  choice,
  language,
  onChange,
}: {
  readonly choice: ScratchpadLanguageId | null;
  readonly language: ScratchpadLanguage;
  readonly onChange: (choice: ScratchpadLanguageId | null) => void;
}) {
  const gt = useGT();
  const { resolvedTheme } = useTheme();
  const [query, setQuery] = useState("");
  const auto: LanguageOption = {
    id: null,
    label: gt({ context: "language picker, follow what the text looks like" })`Auto`,
    extension: "",
  };
  const options: ReadonlyArray<LanguageOption> = [auto, ...SCRATCHPAD_LANGUAGES];
  const name = language.label;
  const label = choice === null ? gt`Auto: ${{ name }}` : name;
  return (
    <Combobox
      items={options}
      filteredItems={options.filter((option) => matchesQuery(option, query))}
      autoHighlight
      itemToStringLabel={(option) => option.label}
      isItemEqualToValue={(a, b) => a.id === b.id}
      value={options.find((option) => option.id === choice) ?? auto}
      onOpenChange={(open) => {
        if (!open) setQuery("");
      }}
      onValueChange={(option) => {
        if (option) onChange(option.id);
      }}
    >
      <ComboboxTrigger
        render={
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            aria-label={gt`Language: ${{ label }}`}
          />
        }
      >
        <PierreEntryIcon
          pathValue={`file.${language.extension}`}
          kind="file"
          theme={resolvedTheme}
          className="size-3.5"
        />
        <span className="max-w-40 truncate">{label}</span>
        <ChevronDownIcon className="opacity-60" />
      </ComboboxTrigger>
      <ComboboxPopup align="start" className="w-56">
        <ComboboxSearchInput
          aria-label={gt`Search languages`}
          placeholder={gt`Search languages`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ComboboxEmpty>
          <T>No matching languages.</T>
        </ComboboxEmpty>
        <ComboboxList>
          {(option: LanguageOption) => (
            <ComboboxItem key={option.id ?? "auto"} value={option}>
              <PierreEntryIcon
                pathValue={`file.${option.id === null ? language.extension : option.extension}`}
                kind="file"
                theme={resolvedTheme}
                className="size-3.5"
              />
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.id === choice ? <CheckIcon className="ml-auto" /> : null}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}

const shortcut = (key: string, held: { mod?: boolean; shift?: boolean; alt?: boolean } = {}) =>
  formatShortcutLabel({
    key,
    modKey: held.mod ?? false,
    shiftKey: held.shift ?? false,
    altKey: held.alt ?? false,
    metaKey: false,
    ctrlKey: false,
  });

export function ScratchpadToolbar({
  choice,
  language,
  empty,
  canUndo,
  canRedo,
  wordWrap,
  formatting,
  copied,
  onLanguageChange,
  onFormat,
  onUndo,
  onRedo,
  onFind,
  onWordWrapChange,
  onCopy,
  onClear,
  onAddToMessage,
}: {
  /** Null follows the text. */
  readonly choice: ScratchpadLanguageId | null;
  readonly language: ScratchpadLanguageId;
  readonly empty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly wordWrap: boolean;
  readonly formatting: boolean;
  readonly copied: boolean;
  readonly onLanguageChange: (choice: ScratchpadLanguageId | null) => void;
  readonly onFormat: () => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onFind: () => void;
  readonly onWordWrapChange: (wordWrap: boolean) => void;
  readonly onCopy: () => void;
  readonly onClear: () => void;
  readonly onAddToMessage?: (() => void) | undefined;
}) {
  const gt = useGT();
  const current = scratchpadLanguage(language);
  const name = current.label;
  const canFormat = current.formatter !== undefined;
  const formatDisabled = !canFormat || empty || formatting;
  const formatLabel = formatting
    ? gt`Formatting…`
    : canFormat
      ? gt`Format (${{ key: shortcut("f", { shift: true, alt: true }) }})`
      : gt`No formatter for ${{ name }}`;
  return (
    <div
      className={cn(
        SURFACE_SUBHEADER_CLASS,
        "h-auto flex-wrap gap-y-0.5 py-1 in-data-[preview-panel-mode=inline]:h-auto in-data-[preview-panel-mode=inline]:py-0",
      )}
      data-surface-subheader
    >
      <LanguagePicker choice={choice} language={current} onChange={onLanguageChange} />
      <div className="ms-auto flex flex-wrap items-center gap-1">
        <SharedTooltipTrigger
          label={formatLabel}
          disabled={false}
          render={
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              aria-label={formatLabel}
              aria-disabled={formatDisabled || undefined}
              onClick={formatDisabled ? undefined : onFormat}
            />
          }
        >
          {formatting ? <Spinner size="sm" /> : <IndentIncreaseIcon className="size-3.5" />}
          <T context="verb, tidies the code in the scratchpad">Format</T>
        </SharedTooltipTrigger>
        <FileSurfaceAction
          label={gt`Undo (${{ key: shortcut("z", { mod: true }) }})`}
          disabled={!canUndo}
          focusableWhenDisabled
          onPress={onUndo}
        >
          <Undo2Icon className="size-3.5" />
        </FileSurfaceAction>
        <FileSurfaceAction
          label={gt`Redo (${{ key: shortcut("z", { mod: true, shift: true }) }})`}
          disabled={!canRedo}
          focusableWhenDisabled
          onPress={onRedo}
        >
          <Redo2Icon className="size-3.5" />
        </FileSurfaceAction>
        <FileSurfaceAction
          label={gt`Find (${{ key: shortcut("f", { mod: true }) }})`}
          disabled={empty}
          focusableWhenDisabled
          onPress={onFind}
        >
          <TextSearchIcon className="size-3.5" />
        </FileSurfaceAction>
        <FileSurfaceAction
          label={wordWrap ? gt`Disable word wrap` : gt`Enable word wrap`}
          pressed={wordWrap}
          onPress={() => onWordWrapChange(!wordWrap)}
        >
          <WrapTextIcon className="size-3.5" />
        </FileSurfaceAction>
        <FileSurfaceAction
          label={gt({ context: "verb, empties the scratchpad" })`Clear`}
          disabled={empty}
          focusableWhenDisabled
          onPress={onClear}
        >
          <BrushCleaningIcon className="size-3.5" />
        </FileSurfaceAction>
        <FileSurfaceAction
          label={copied ? gt`Copied` : gt`Copy contents`}
          disabled={empty}
          focusableWhenDisabled
          onPress={onCopy}
        >
          {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
        </FileSurfaceAction>
        {onAddToMessage ? (
          <FileSurfaceAction
            label={gt`Add to message`}
            disabled={empty}
            focusableWhenDisabled
            onPress={onAddToMessage}
          >
            <MessageSquarePlusIcon className="size-3.5" />
          </FileSurfaceAction>
        ) : null}
      </div>
    </div>
  );
}
