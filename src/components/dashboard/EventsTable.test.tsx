import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventsTable } from "./EventsTable";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { StoredEvent } from "@/types";

const mockEvent: StoredEvent = {
  eventId: "test-event-1",
  timestamp: Date.now(),
  payload: {
    event: "com.jamf.setupmanager.finished",
    name: "Finished",
    timestamp: new Date().toISOString(),
    started: new Date().toISOString(),
    finished: new Date().toISOString(),
    duration: 60,
    modelName: "MacBook Pro",
    modelIdentifier: "Mac15,3",
    macOSBuild: "24A335",
    macOSVersion: "15.0",
    serialNumber: "TEST001",
    setupManagerVersion: "2.0.0",
  },
};

describe("EventsTable - Disable Buttons (UI-02, UI-03)", () => {
  it("renders disable button in Active view", () => {
    const onDisableToggle = vi.fn();

    render(
      <TooltipProvider>
        <EventsTable
          events={[mockEvent]}
          showDisabled={false}
          disablingIds={new Set()}
          onDisableToggle={onDisableToggle}
        />
      </TooltipProvider>
    );

    const disableButton = screen.getByRole("button", { name: /disable/i });
    expect(disableButton).toBeInTheDocument();
  });

  it("renders enable button in Disabled view", () => {
    const onDisableToggle = vi.fn();

    render(
      <TooltipProvider>
        <EventsTable
          events={[mockEvent]}
          showDisabled={true}
          disablingIds={new Set()}
          onDisableToggle={onDisableToggle}
        />
      </TooltipProvider>
    );

    const enableButton = screen.getByRole("button", { name: /enable/i });
    expect(enableButton).toBeInTheDocument();
  });

  it("calls onDisableToggle with eventId and index when disable button clicked", async () => {
    const user = userEvent.setup();
    const onDisableToggle = vi.fn();

    render(
      <TooltipProvider>
        <EventsTable
          events={[mockEvent]}
          showDisabled={false}
          disablingIds={new Set()}
          onDisableToggle={onDisableToggle}
        />
      </TooltipProvider>
    );

    const disableButton = screen.getByRole("button", { name: /disable/i });
    await user.click(disableButton);

    expect(onDisableToggle).toHaveBeenCalledWith("test-event-1", 0);
  });

  it("calls onDisableToggle with eventId and index when enable button clicked", async () => {
    const user = userEvent.setup();
    const onDisableToggle = vi.fn();

    render(
      <TooltipProvider>
        <EventsTable
          events={[mockEvent]}
          showDisabled={true}
          disablingIds={new Set()}
          onDisableToggle={onDisableToggle}
        />
      </TooltipProvider>
    );

    const enableButton = screen.getByRole("button", { name: /enable/i });
    await user.click(enableButton);

    expect(onDisableToggle).toHaveBeenCalledWith("test-event-1", 0);
  });

  it("passes correct row index for multiple events", async () => {
    const user = userEvent.setup();
    const onDisableToggle = vi.fn();
    const events = [
      { ...mockEvent, eventId: "event-1" },
      { ...mockEvent, eventId: "event-2" },
      { ...mockEvent, eventId: "event-3" },
    ];

    render(
      <TooltipProvider>
        <EventsTable
          events={events}
          showDisabled={false}
          disablingIds={new Set()}
          onDisableToggle={onDisableToggle}
        />
      </TooltipProvider>
    );

    const rows = screen.getAllByRole("row");
    // Skip header row (index 0), get second event row (index 2)
    const secondEventRow = rows[2];
    const disableButton = within(secondEventRow).getByRole("button", { name: /disable/i });

    await user.click(disableButton);

    // Should pass index 1 (second event in array)
    expect(onDisableToggle).toHaveBeenCalledWith("event-2", 1);
  });
});
