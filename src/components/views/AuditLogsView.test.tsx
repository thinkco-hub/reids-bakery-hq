import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AuditLogsView from "./AuditLogsView";

const todayEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "audit-1",
  timestamp: new Date().toISOString(),
  userId: "user-1",
  userName: "Ana Reyes",
  userRole: "cashier",
  action: "sale.completed",
  details: "Walk-in sale SALE-0001 completed",
  ...overrides,
});

describe("AuditLogsView", () => {
  it("shows the raw action key for an unknown action and still matches it in search", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      "bakery.auditLog",
      JSON.stringify([todayEntry({ id: "legacy-1", action: "legacy.mystery_action" })])
    );

    render(<AuditLogsView />);
    expect(screen.getAllByText("legacy.mystery_action").length).toBeGreaterThan(0);

    const search = screen.getByLabelText("Search audit logs by user, action or details");
    await user.type(search, "mystery");
    expect(screen.getAllByText("legacy.mystery_action").length).toBeGreaterThan(0);
    expect(screen.getByRole("status")).toHaveTextContent("1 entry");
  });

  it("keeps the friendly label for a known action", () => {
    localStorage.setItem("bakery.auditLog", JSON.stringify([todayEntry()]));
    render(<AuditLogsView />);
    expect(screen.getAllByText("POS sale completed").length).toBeGreaterThan(0);
  });
});
