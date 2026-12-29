import { useGT, useLocale } from "gt-react";
import type { ReactNode } from "react";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SelectButton } from "../ui/select";

export function SettingsCheckboxMenu<Key extends string>({
  label,
  options,
  onChange,
}: {
  label: string;
  options: readonly { key: Key; label: string; checked: boolean; icon?: ReactNode }[];
  onChange: (key: Key, checked: boolean) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const selected = options.filter((option) => option.checked);
  const names = new Intl.ListFormat(locale, { type: "conjunction", style: "narrow" }).format(
    selected.map((option) => option.label),
  );
  const summary =
    selected.length === 0 ? gt`None` : selected.length === options.length ? gt`All` : names;
  return (
    <Menu>
      <MenuTrigger
        render={
          <SelectButton
            size="sm"
            className="w-full @min-[32rem]/settings-row:w-52"
            aria-label={label}
            title={names}
          />
        }
      >
        <span className="truncate">{summary}</span>
      </MenuTrigger>
      <MenuPopup align="end">
        {options.map((option) => (
          <MenuCheckboxItem
            key={option.key}
            indicatorPlacement="end"
            closeOnClick={false}
            checked={option.checked}
            onCheckedChange={(checked) => onChange(option.key, checked)}
          >
            <span className="flex items-center gap-2">
              {option.icon}
              {option.label}
            </span>
          </MenuCheckboxItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
