"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  type Competition,
  type ManualCompetition,
  type ParticipationPlan,
  type Workspace,
  canonicalUrl,
} from "@/lib/model";
import { createWorkspaceStore } from "@/lib/workspace-store";
import { withParticipationPlan } from "@/lib/workspace";
import { toggleSavedCompetition } from "@/lib/saved-competitions";

export function useWorkspacePersistence({
  competitions,
  initialWorkspace,
  mode,
  now,
}: {
  competitions: Competition[];
  initialWorkspace: Workspace;
  mode: "local" | "cloud";
  now: number;
}) {
  const [store] = useState(() => createWorkspaceStore(initialWorkspace, mode, now, competitions));
  useEffect(
    () => store.synchronize(competitions, initialWorkspace),
    [store, competitions, initialWorkspace],
  );
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const [syncMessage, setSyncMessage] = useState("");
  const { workspace } = snapshot;

  function persist(change: (previous: Workspace) => Workspace) {
    setSyncMessage("");
    return store.update(change);
  }
  return {
    store,
    ...snapshot,
    syncMessage,
    setSyncMessage,
    persist,
    toggleSaved(library: Competition[], id: string) {
      const item = library.find((item) => item.id === id);
      if (item) persist((previous) => toggleSavedCompetition(previous, item));
    },
    saveNote(id: string, note: string) {
      return persist((previous) => {
        const notes = { ...previous.notes };
        if (note.trim()) notes[id] = note;
        else delete notes[id];
        return { ...previous, notes };
      });
    },
    savePlan(library: Competition[], id: string, plan: ParticipationPlan | null) {
      return persist((previous) =>
        withParticipationPlan(
          previous,
          id,
          plan,
          library.find((item) => item.id === id),
        ),
      );
    },
    // Returns the existing listing's ID when the link duplicates a catalog item.
    saveManual(items: Competition[], item: ManualCompetition): boolean | { duplicate: string } {
      const duplicate = items.find(
        (other) => other.id !== item.id && canonicalUrl(other.url) === canonicalUrl(item.url),
      );
      if (duplicate) {
        if (workspace.manualCompetitions.some((other) => other.id === item.id)) {
          setSyncMessage(
            "That link is already listed. Keep a distinct URL for this personal listing.",
          );
          return false;
        }
        if (
          !persist((previous) => ({
            ...previous,
            saved: [...new Set([...previous.saved, duplicate.id])],
          }))
        )
          return false;
        setSyncMessage("That link is already listed. Saved the existing competition instead.");
        return { duplicate: duplicate.id };
      }
      return persist((previous) => ({
        ...previous,
        manualCompetitions: [
          ...previous.manualCompetitions.filter((other) => other.id !== item.id),
          item,
        ],
        saved: [...new Set([...previous.saved, item.id])],
      }));
    },
  };
}
