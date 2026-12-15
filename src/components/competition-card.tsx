"use client";

import { Bookmark, Columns2 } from "lucide-react";
import {
  type Competition,
  type ParticipationPlan,
  deadlineTime,
  displayDeadline,
  endDate,
  isActive,
} from "@/lib/model";
import { formatDate, relativeDeadline, type rankCompetition } from "@/lib/ranking";
import { categoryExplainers, effortLabel, glanceFacts } from "@/lib/choose";
import { CompetitionCover } from "./competition-cover";

export type Ranked = ReturnType<typeof rankCompetition>;
const sourceNames = {
  kaggle: "Kaggle",
  evalai: "EvalAI",
  drivendata: "DrivenData",
  aicrowd: "AIcrowd",
  mlh: "MLH",
  hackclub: "Hack Club",
  devevents: "dev.events",
  halokampus: "HaloKampus",
  zindi: "Zindi",
  codabench: "Codabench",
  codalab: "CodaLab",
  devpost: "Devpost",
  tensorhack: "TensorHack",
  manual: "Added by you",
};
const categoryNames = {
  "ML / Data science": "ML / Data",
  Hackathon: "Hackathon",
  "Research challenge": "Research",
};

export function CompetitionCard({
  item,
  saved,
  dismissed,
  now,
  eagerArtwork = false,
  isNew = false,
  hasNote = false,
  snapshot = false,
  plan,
  compared,
  compareDisabled,
  onCompare,
  onSave,
  onDismiss,
  onTopic,
  onOpen,
}: {
  item: Competition;
  saved: boolean;
  dismissed: boolean;
  now: number;
  eagerArtwork?: boolean;
  isNew?: boolean;
  hasNote?: boolean;
  snapshot?: boolean;
  plan?: ParticipationPlan;
  compared: boolean;
  compareDisabled: boolean;
  onCompare: () => void;
  onSave: () => void;
  onDismiss: () => void;
  onTopic: (topic: string) => void;
  onOpen: () => void;
}) {
  const archived = !isActive(item, now);
  const end = displayDeadline(item);
  const listedOnly = !endDate(item) && Boolean(item.listedDeadline);
  const relative = relativeDeadline(end, now);
  const date =
    relative === "Long-running" ? "Long-running" : end ? formatDate(end) : "Not published";
  const dateKind = item.submissionEndsAt
    ? "Submissions"
    : item.challengeEndsAt
      ? "Challenge"
      : item.eventEndsAt
        ? "Event"
        : listedOnly
          ? "Listed cutoff"
          : "End date";
  const dateNote =
    listedOnly && end && deadlineTime(end) <= now
      ? "Listed cutoff passed · end unverified"
      : relative.startsWith("Ends in ")
        ? `${dateKind} · ${relative.slice(8)} left`
        : relative === "Time/zone unlisted"
          ? `${dateKind} · time unlisted`
          : dateKind;
  const soon =
    !archived && Boolean(end && deadlineTime(end) > now && deadlineTime(end) - now < 7 * 86400000);
  const reward = item.reward?.replace(/\b(usd|eur|gbp)\b/gi, (currency) => currency.toUpperCase());
  const facts = glanceFacts(item, now);

  return (
    <article
      className={`competition-row ${dismissed ? "is-dismissed" : ""}`}
      data-testid="competition-card"
    >
      <button className="card-cover-trigger" onClick={onOpen} aria-label={`Preview ${item.title}`}>
        <CompetitionCover item={item} eager={eagerArtwork} />
      </button>
      <div className="competition-copy">
        <div className="competition-meta">
          <span>{sourceNames[item.source]}</span>
          <span className="meta-divider" aria-hidden="true">
            /
          </span>
          <span className="category-name" title={categoryExplainers[item.category]}>
            {categoryNames[item.category]}
            <span className="sr-only">: {categoryExplainers[item.category]}</span>
          </span>
          <span className="effort-label">{effortLabel(item)}</span>
          {item.metadataSource && <span>via {item.metadataSource.name}</span>}
          {isNew && <span className="new-listing">New</span>}
          {hasNote && <span className="note-indicator">Has note</span>}
          {plan && (
            <span className="plan-indicator" title="Your private participation progress">
              Plan: {plan.stage}
              {plan.tasks.length > 0 &&
                ` · ${plan.tasks.filter((task) => task.done).length}/${plan.tasks.length} tasks`}
            </span>
          )}
          {archived && !snapshot && <span className="snapshot-indicator">Archived</span>}
          {snapshot && <span className="snapshot-indicator">Saved snapshot</span>}
        </div>
        <h2>
          <button onClick={onOpen}>{item.title}</button>
        </h2>
        <ul className="card-facts" aria-label={`At a glance: ${item.title}`}>
          <li>{facts.format}</li>
          <li>{facts.cost}</li>
          <li className={`fact-prize ${facts.hasPrize ? "" : "not-published"}`} title={facts.prize}>
            {facts.hasPrize ? reward : facts.prize}
          </li>
          <li>{facts.timeLeft}</li>
          <li className={`fact-registration registration-${facts.registration}`}>
            {facts.registration === "unknown"
              ? "Registration unknown"
              : `Registration ${facts.registration}`}
          </li>
        </ul>
        <p className="competition-description">
          {item.description ||
            "Task details and participation rules are on the official event page."}
        </p>
        {item.tags.length > 0 && (
          <div className="competition-tags" aria-label={`Topics for ${item.title}`}>
            {[...new Set(item.tags)].map((tag) => (
              <button key={tag} onClick={() => onTopic(tag)} aria-label={`Filter by topic: ${tag}`}>
                {tag}
              </button>
            ))}
          </div>
        )}
        <div className="competition-details">
          <button
            className="why-button"
            onClick={onOpen}
            aria-label={`Why ${item.title} is recommended`}
          >
            Why listed
          </button>
          <button
            className="less-button"
            aria-label={`${dismissed ? "Undo less relevant for" : "Show less like"} ${item.title}`}
            aria-pressed={dismissed}
            onClick={onDismiss}
          >
            {dismissed ? "Undo feedback" : "Less relevant"}
          </button>
          <button
            className="compare-toggle"
            aria-label={`Compare ${item.title}`}
            aria-pressed={compared}
            disabled={compareDisabled}
            title={
              compareDisabled
                ? "Compare up to four listings. Remove one to select another."
                : undefined
            }
            onClick={onCompare}
          >
            <Columns2 size={12} /> Compare
          </button>
        </div>
      </div>
      <div className={`timeline-column ${soon ? "closing-soon" : ""}`}>
        <span className="column-label">
          {archived ? "Ended" : listedOnly ? "Listed cutoff" : "Ends"}
        </span>
        <strong>{date}</strong>
        <span>{dateNote}</span>
      </div>
      <div className="reward-column">
        <span className="column-label">Prize / reward</span>
        <strong className={!item.reward ? "not-published" : ""}>{reward || "Not listed"}</strong>
      </div>
      <button
        className={`save-button ${saved ? "is-saved" : ""}`}
        aria-label={`${saved ? "Unsave" : "Save"} ${item.title}`}
        aria-pressed={saved}
        onClick={onSave}
      >
        <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
      </button>
    </article>
  );
}
