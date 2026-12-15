"use client";

import { type RefObject } from "react";
import { ArrowUpRight, MessageCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Profile } from "@/lib/model";

export function DirectoryHeading({
  archive,
  profile,
  assistantTriggerRef,
  onAdd,
  onPreferences,
  onAsk,
}: {
  archive: boolean;
  profile: Profile;
  assistantTriggerRef: RefObject<HTMLButtonElement | null>;
  onAdd: () => void;
  onPreferences: () => void;
  onAsk: () => void;
}) {
  return (
    <section className="directory-heading">
      <div>
        <div className="heading-title">
          <h1>
            <span className="text-highlight">Competitions</span>
          </h1>
          <Button
            variant="outline"
            className="add-competition"
            aria-label="Add competition"
            onClick={onAdd}
          >
            <Plus size={15} />
            <span>Add</span>
          </Button>
        </div>
        <p className="directory-intro">
          {archive
            ? "Ended saved competitions, with your notes and plans kept."
            : "Active and upcoming, across your connected sources."}
        </p>
      </div>
      <div className="directory-heading-actions">
        <div className="profile-summary">
          <span>
            {profile.country}
            {profile.student ? " / Student" : ""}
          </span>
          <button onClick={onPreferences} aria-label="Edit interests">
            {profile.interests.length
              ? profile.interests.slice(0, 3).join(" · ")
              : "Set your interests"}
            <ArrowUpRight size={13} />
          </button>
        </div>
        <button
          ref={assistantTriggerRef}
          className="assistant-trigger"
          aria-label="Ask Siggo"
          onClick={onAsk}
        >
          <MessageCircle size={16} />
          <span>Ask Siggo</span>
        </button>
      </div>
    </section>
  );
}
