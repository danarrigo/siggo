"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type Effort,
  type Format,
  type Goal,
  type PickerAnswers,
  effortLabels,
  goalLabels,
} from "@/lib/choose";

const timeOptions: [Effort | "any", string][] = [
  ["weekend", effortLabels.weekend],
  ["weeks", effortLabels.weeks],
  ["months", effortLabels.months],
  ["any", "Any length"],
];
const formatOptions: [Format | "any", string][] = [
  ["online", "Online"],
  ["in-person", "In person"],
  ["any", "Either"],
];
const goalOptions: [Goal, string, string][] = [
  ["prize", goalLabels.prize, "Listings with a published prize first"],
  ["learning", goalLabels.learning, "ML / Data science and research challenges first"],
  ["portfolio", goalLabels.portfolio, "Hackathons first"],
];

function Question<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T | null;
  options: [T, string, string?][];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="picker-question">
      <legend>{legend}</legend>
      <div>
        {options.map(([option, label, hint]) => (
          <label key={option} className="picker-option">
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            <span>
              {label}
              {hint && <small>{hint}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function HelpMeChoose({
  initial,
  active,
  onApply,
  onReset,
  onClose,
}: {
  initial: PickerAnswers;
  active: boolean;
  onApply: (answers: PickerAnswers) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState(initial);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="picker-dialog">
        <DialogHeader>
          <DialogTitle>
            Help me <span className="text-highlight">choose</span>
          </DialogTitle>
          <DialogDescription>
            Three quick questions narrow and reorder the list. Answers stay in this page&apos;s
            address and are not saved or sent anywhere.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onApply(answers);
          }}
        >
          <Question
            legend="How much time do you have?"
            name="picker-time"
            value={answers.time}
            options={timeOptions}
            onChange={(time) => setAnswers({ ...answers, time })}
          />
          <Question
            legend="Which format works for you?"
            name="picker-format"
            value={answers.format}
            options={formatOptions}
            onChange={(format) => setAnswers({ ...answers, format })}
          />
          <Question
            legend="What is your main goal?"
            name="picker-goal"
            value={answers.goal}
            options={goalOptions}
            onChange={(goal) => setAnswers({ ...answers, goal })}
          />
          <p className="picker-note">
            Time is estimated from published dates; listings without them are hidden while a time is
            chosen. Hybrid events count as both online and in person.
          </p>
          <DialogFooter>
            {active && (
              <Button type="button" variant="outline" onClick={onReset}>
                Reset
              </Button>
            )}
            <Button type="submit">Show matches</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
