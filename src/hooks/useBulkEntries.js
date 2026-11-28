import { createContext, useContext } from "react";

export const BulkEntriesContext = createContext(null);

export function useBulkEntries() {
  const ctx = useContext(BulkEntriesContext);
  if (!ctx) {
    throw new Error("useBulkEntries must be used within BulkEntriesProvider");
  }
  return ctx;
}
