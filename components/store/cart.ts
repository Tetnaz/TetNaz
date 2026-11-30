"use client";

import { useSyncExternalStore } from "react";
import type { Selection } from "@/lib/pricing";

// The cart lives in the visitor's browser until they check out. Prices shown here
// are for display; the server re-prices everything when the order is placed.

export type CartEntry = { id: string; slug: string; name: string; selection: Selection; summary: string[]; total: number };

const KEY = "tetnaz-cart";
const listeners = new Set<() => void>();
let cache: CartEntry[] | null = null;

function read(): CartEntry[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(cache)) cache = [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(entries: CartEntry[]) {
  cache = entries;
  localStorage.setItem(KEY, JSON.stringify(entries));
  listeners.forEach((l) => l());
}

export const cart = {
  add(entry: Omit<CartEntry, "id">) {
    write([...read(), { ...entry, id: Math.random().toString(36).slice(2, 10) }]);
  },
  remove(id: string) {
    write(read().filter((e) => e.id !== id));
  },
  clear() {
    write([]);
  },
};

const EMPTY: CartEntry[] = [];

export function useCart() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) {
          cache = null;
          cb();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    read,
    () => EMPTY,
  );
}
