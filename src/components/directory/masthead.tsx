"use client";

import Link from "next/link";
import { Bell, LogIn, LogOut, Settings2 } from "lucide-react";

export function Masthead({
  testData,
  mode,
  guest,
  canSignIn,
  updateCount,
  liveSources,
  sourceCount,
  onReminders,
  onCoverage,
  onPreferences,
  onSignIn,
  onSignOut,
}: {
  testData: boolean;
  mode: "local" | "cloud";
  guest: boolean;
  canSignIn: boolean;
  updateCount: number;
  liveSources: number;
  sourceCount: number;
  onReminders: () => void;
  onCoverage: () => void;
  onPreferences: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link href="/" className="brand" aria-label="Siggo home">
          siggo
          <span className="brand-rule" aria-hidden="true" />
        </Link>
        <span className="masthead-description">Competition index</span>
        <div className="masthead-actions">
          <span className={`workspace-mode ${testData ? "test-mode" : ""}`}>
            {testData
              ? "Test data"
              : mode === "local"
                ? guest
                  ? "Guest"
                  : "Local preview"
                : "Private"}
          </span>
          <button
            className="reminders-trigger"
            aria-label={`View deadline reminders and updates${updateCount ? ` (${updateCount})` : ""}`}
            onClick={onReminders}
          >
            <Bell size={17} />
            {updateCount > 0 && <span>{updateCount}</span>}
          </button>
          <button onClick={onCoverage} aria-label="View source coverage" className="header-button">
            Sources{" "}
            <span>
              {liveSources}/{sourceCount}
            </span>
          </button>
          <button
            onClick={onPreferences}
            aria-label="Open preferences"
            className="header-button preferences-button"
          >
            <Settings2 size={16} className="preference-icon" />
            <span className="preferences-label">Preferences</span>
          </button>
          {canSignIn && mode === "local" && (
            <button className="header-button" aria-label="Sign in" onClick={onSignIn}>
              <LogIn size={15} />
              <span>Sign in</span>
            </button>
          )}
          {mode === "cloud" && (
            <button className="header-icon" aria-label="Sign out" onClick={onSignOut}>
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
