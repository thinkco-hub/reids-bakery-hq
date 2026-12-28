import { describe, expect, it } from "vitest";
import { getAuditLog, recordAuditEvent } from "./auditLog";

const AUDIT_KEY = "bakery.auditLog";

const validEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "audit-1",
  timestamp: "2026-12-28T09:00:00.000Z",
  userId: "user-1",
  userName: "Owner",
  userRole: "super_admin",
  action: "auth.login.success",
  entityType: "User",
  entityId: "user-1",
  details: "Logged in",
  ...overrides,
});

describe("audit log storage shape", () => {
  it("ignores non-array and malformed JSON payloads", () => {
    for (const raw of ["{}", "123", '"text"', "true", "null", "[null]", "{not json"]) {
      localStorage.setItem(AUDIT_KEY, raw);
      expect(getAuditLog()).toEqual([]);
    }
  });

  it("keeps valid entries, including legacy roles and unknown actions, and drops invalid ones", () => {
    localStorage.setItem(
      AUDIT_KEY,
      JSON.stringify([
        validEntry({ id: "ok-1" }),
        validEntry({
          id: "ok-2",
          action: "legacy.mystery_action",
          userRole: "staff",
          entityId: undefined,
          details: undefined,
        }),
        validEntry({
          id: "ok-3",
          userId: null,
          userRole: null,
          entityType: undefined,
          entityId: undefined,
          details: undefined,
        }),
        validEntry({ id: undefined }),
        validEntry({ id: "bad-timestamp", timestamp: "not-a-date" }),
        validEntry({ id: "bad-user-id", userId: 42 }),
        validEntry({ id: "bad-role", userRole: 7 }),
        validEntry({ id: "bad-action", action: 9 }),
        validEntry({ id: "bad-name", userName: null }),
        validEntry({ id: "bad-details", details: 5 }),
        null,
        "text",
      ])
    );

    const entries = getAuditLog();
    expect(entries.map((entry) => entry.id)).toEqual(["ok-3", "ok-2", "ok-1"]);
    expect(entries.find((entry) => entry.id === "ok-2")).toMatchObject({
      action: "legacy.mystery_action",
      userRole: "staff",
    });
  });

  it("appends to a malformed store without throwing", () => {
    for (const raw of ["{}", "[null]", "42", '"oops"', "false"]) {
      localStorage.setItem(AUDIT_KEY, raw);
      expect(() =>
        recordAuditEvent({
          userId: null,
          userName: "Ana",
          userRole: null,
          action: "auth.login.failure",
          details: "Failed login attempt (1/5)",
        })
      ).not.toThrow();
      expect(getAuditLog()).toHaveLength(1);
      expect(getAuditLog()[0]).toMatchObject({
        userName: "Ana",
        action: "auth.login.failure",
      });
    }
  });
});
