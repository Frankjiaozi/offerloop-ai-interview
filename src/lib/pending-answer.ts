interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function pendingAnswerKey(sessionId: string) {
  return `offerloop:pending-answer:${sessionId}`;
}

export function getOrCreatePendingAnswerId(
  storage: StorageLike,
  sessionId: string,
  createId: () => string,
) {
  const key = pendingAnswerKey(sessionId);
  const existing = storage.getItem(key);
  if (existing) {
    return existing;
  }
  const id = createId();
  storage.setItem(key, id);
  return id;
}

export function clearPendingAnswerId(
  storage: StorageLike,
  sessionId: string,
) {
  storage.removeItem(pendingAnswerKey(sessionId));
}
