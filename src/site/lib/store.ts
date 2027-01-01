"use client";

import { useSyncExternalStore } from "react";
import { defaultQuote, type Currency, type Quote } from "./pricing";

/* A very small shared store: the quote being built, the currency, and which world the visitor is inside. */
type State = {
  cur: Currency;
  quote: Quote;
  /* Index of the world on screen, or -1 outside the descent. */
  world: number;
  /* True once the loader has lifted. */
  ready: boolean;
};

const initial: State = { cur: "usd", quote: defaultQuote, world: -1, ready: false };
let state = initial;
const subs = new Set<() => void>();

export const store = {
  get: () => state,
  set(patch: Partial<State>) {
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};

/* Select a primitive or a stable reference; a selector that builds a new object would re-render forever. */
export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(state),
    () => select(initial),
  );
}
