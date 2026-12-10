import type { AppDatabase } from "./client";
import { getDatabase } from "./client";
import { seedDatabaseOnce } from "@/server/seed";
import { recoverStaleLocks } from "@/server/repositories/session-repository";

interface DatabaseGlobal {
  __offerloopDatabase?: AppDatabase;
}

export function getReadyDatabase() {
  const globalState = globalThis as typeof globalThis & DatabaseGlobal;
  if (!globalState.__offerloopDatabase) {
    globalState.__offerloopDatabase = getDatabase();
  }
  seedDatabaseOnce(globalState.__offerloopDatabase);
  recoverStaleLocks(globalState.__offerloopDatabase);
  return globalState.__offerloopDatabase;
}
