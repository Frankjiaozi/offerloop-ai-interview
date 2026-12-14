"use client";

import { useEffect, useMemo, useState } from "react";
import type { MaterialKind } from "@/contracts/knowledge";
import {
  clearMaterialDrafts,
  createEmptyMaterialDrafts,
  getFilledMaterialCount,
  getInvalidMaterialKinds,
  getMaterialValidationMessage,
  hasAnyMaterialDraft,
  persistMaterialDrafts,
  readMaterialDrafts,
  toCandidateMaterials,
  type MaterialDraft,
  type MaterialDraftMap,
} from "@/lib/material-drafts";

export interface MaterialDraftsController {
  drafts: MaterialDraftMap;
  filledCount: number;
  invalidKinds: MaterialKind[];
  hasDrafts: boolean;
  validationMessage: string | null;
  materials: ReturnType<typeof toCandidateMaterials>;
  updateDraft: (kind: MaterialKind, patch: Partial<MaterialDraft>) => void;
  clear: () => void;
}

export function useMaterialDrafts(): MaterialDraftsController {
  const [drafts, setDrafts] = useState(createEmptyMaterialDrafts);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    setDrafts(readMaterialDrafts(window.localStorage));
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    persistMaterialDrafts(window.localStorage, drafts);
  }, [drafts, storageReady]);

  function updateDraft(kind: MaterialKind, patch: Partial<MaterialDraft>) {
    setDrafts((current) => ({
      ...current,
      [kind]: {
        ...current[kind],
        ...patch,
      },
    }));
  }

  function clear() {
    clearMaterialDrafts(window.localStorage);
    setDrafts(createEmptyMaterialDrafts());
  }

  const materials = useMemo(() => toCandidateMaterials(drafts), [drafts]);
  const invalidKinds = useMemo(
    () => getInvalidMaterialKinds(drafts),
    [drafts],
  );
  const filledCount = useMemo(
    () => getFilledMaterialCount(drafts),
    [drafts],
  );
  const hasDrafts = useMemo(() => hasAnyMaterialDraft(drafts), [drafts]);
  const validationMessage = useMemo(
    () => getMaterialValidationMessage(drafts),
    [drafts],
  );

  return {
    drafts,
    filledCount,
    invalidKinds,
    hasDrafts,
    validationMessage,
    materials,
    updateDraft,
    clear,
  };
}
