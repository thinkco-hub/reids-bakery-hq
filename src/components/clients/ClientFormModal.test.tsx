import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ClientFormModal from "./ClientFormModal";
import { initialClients } from "../../data/initialClients";

describe("ClientFormModal", () => {
  it("saves the name without its surrounding spaces", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <ClientFormModal
        initial={{ ...initialClients[0], name: "  Cafe Luna  " }}
        onClose={() => {}}
        onSave={onSave}
      />
    );
    await user.click(screen.getByRole("button", { name: "Save Client" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Cafe Luna" }));
  });

  it("blocks the save until the name is real and the contact is complete", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ClientFormModal initial={null} onClose={() => {}} onSave={onSave} />);
    const save = screen.getByRole("button", { name: "Save Client" });

    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("Client / Business Name"), "  Kape Haus  ");
    // An empty contact stays allowed; the cashier fills it at the counter.
    expect(save).toBeEnabled();

    await user.type(screen.getByLabelText("Contact Number"), "0917");
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("Contact Number"), "1234567");
    expect(save).toBeEnabled();

    await user.click(save);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Kape Haus", contact: "09171234567" })
    );
  });
});
