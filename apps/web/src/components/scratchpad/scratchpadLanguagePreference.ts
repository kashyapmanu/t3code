import * as Schema from "effect/Schema";

import { readLocalStorageValue, writeLocalStorageValue } from "~/hooks/useLocalStorage";

import { SCRATCHPAD_LANGUAGES, type ScratchpadLanguageId } from "./scratchpadLanguages";

const LAST_LANGUAGE_KEY = "t3code:scratchpad:language";
const LastLanguage = Schema.NullOr(Schema.Literals(SCRATCHPAD_LANGUAGES.map(({ id }) => id)));

/** The language last picked on this device, which a new scratchpad starts in. Null is Auto. */
export const lastScratchpadLanguage = () =>
  readLocalStorageValue(LAST_LANGUAGE_KEY, null, LastLanguage);

export const rememberScratchpadLanguage = (language: ScratchpadLanguageId | null) =>
  writeLocalStorageValue(LAST_LANGUAGE_KEY, language, null, LastLanguage);
