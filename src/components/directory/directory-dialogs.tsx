"use client";

import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { type Competition, type SourceStatus } from "@/lib/model";
import { SourceCoverage } from "../source-coverage";

export type FeedbackAction = { kind: "dismiss"; item: Competition } | { kind: "reset" };

export function FeedbackDialog({
  action,
  onCancel,
  onConfirm,
}: {
  action: FeedbackAction;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {action.kind === "reset" ? "Reset relevance feedback?" : "Mark as less relevant?"}
          </DialogTitle>
          <DialogDescription>
            {action.kind === "reset"
              ? "Clear all your Less relevant feedback and restore normal rankings. Your saved competitions, notes, plans, and preferences will stay unchanged."
              : `“${action.item.title}” will move lower in relevance rankings, not be deleted. You can reverse this with Undo feedback on its card or Reset relevance feedback.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>
            {action.kind === "reset" ? "Reset feedback" : "Mark less relevant"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CoverageDialog({
  sources,
  now,
  onOpenChange,
}: {
  sources: SourceStatus[];
  now: number;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="coverage-dialog">
        <DialogHeader>
          <DialogTitle>
            Source <span className="text-highlight">coverage</span>
          </DialogTitle>
          <DialogDescription>
            What is connected, when it was checked, and what is missing.
          </DialogDescription>
        </DialogHeader>
        <SourceCoverage sources={sources} now={now} expanded />
        <p className="coverage-footer">
          Failed sources retain their last successful snapshot. Verify deadlines and eligibility on
          the official event page.{" "}
          <a href="https://info.devpost.com/terms" target="_blank" rel="noopener noreferrer">
            Devpost terms
            <ArrowUpRight size={12} />
          </a>
        </p>
      </DialogContent>
    </Dialog>
  );
}
