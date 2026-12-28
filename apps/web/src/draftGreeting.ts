import * as Schema from "effect/Schema";

import { useLocalStorage } from "./hooks/useLocalStorage";

const DEFAULT_GREETING_NAME = "Manu";

/** What new threads call the person. Empty greets without a name. */
export function useGreetingName() {
  return useLocalStorage<string, string>(
    "t3code:greeting-name",
    DEFAULT_GREETING_NAME,
    Schema.String,
  );
}

// English in every language: this fork greets one person, and wordplay does not survive catalogs.
const GREETINGS = {
  morning: [
    "Good morning, {name}",
    "Morning, {name}. Ready when you are",
    "A fresh start, {name}",
    "Coffee first, {name}?",
  ],
  afternoon: [
    "Good afternoon, {name}",
    "Welcome back, {name}",
    "Back at it, {name}",
    "Hope the day's going well, {name}",
  ],
  evening: [
    "Good evening, {name}",
    "Evening, {name}. What's on your mind?",
    "Good to see you, {name}",
    "One more idea, {name}?",
  ],
  night: [
    "Still up, {name}?",
    "Hello, night owl",
    "It's quiet now, {name}",
    "Late one tonight, {name}?",
  ],
} as const;

function partOfDay(hour: number): keyof typeof GREETINGS {
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 12) return "morning";
  return hour < 17 ? "afternoon" : "evening";
}

/** One greeting per seed, so a thread keeps its greeting when it is opened again. */
export function draftGreeting(seed: string, hour: number, name: string) {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  const greetings = GREETINGS[partOfDay(hour)];
  const greeting = greetings[hash % greetings.length] ?? greetings[0];
  const trimmed = name.trim();
  return trimmed ? greeting.replace("{name}", () => trimmed) : greeting.replace(", {name}", "");
}
