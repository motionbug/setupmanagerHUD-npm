import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Filters } from "./Filters";
import type { FilterState, StoredEvent } from "@/types";

const DEFAULT_FILTERS: FilterState = {
  eventType: "all",
  macOSVersion: "",
  model: "",
  timeRange: "all",
  search: "",
};

const mockEvents: StoredEvent[] = [
  {
    eventId: "test-1",
    timestamp: Date.now(),
    payload: {
      event: "com.jamf.setupmanager.started",
      name: "Started",
      timestamp: new Date().toISOString(),
      started: new Date().toISOString(),
      modelName: "MacBook Pro",
      modelIdentifier: "Mac15,3",
      macOSBuild: "24A335",
      macOSVersion: "15.0",
      serialNumber: "TEST001",
      setupManagerVersion: "2.0.0",
    },
  },
];

describe("Filters - Disable Toggle (UI-01)", () => {
  it("renders Active and Disabled tabs", () => {
    const onFiltersChange = vi.fn();
    const onShowDisabledChange = vi.fn();

    render(
      <Filters
        filters={DEFAULT_FILTERS}
        onFiltersChange={onFiltersChange}
        events={mockEvents}
        showDisabled={false}
        onShowDisabledChange={onShowDisabledChange}
      />
    );

    expect(screen.getByRole("tab", { name: /active/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /disabled/i })).toBeInTheDocument();
  });

  it("defaults to Active tab when showDisabled is false", () => {
    const onFiltersChange = vi.fn();
    const onShowDisabledChange = vi.fn();

    render(
      <Filters
        filters={DEFAULT_FILTERS}
        onFiltersChange={onFiltersChange}
        events={mockEvents}
        showDisabled={false}
        onShowDisabledChange={onShowDisabledChange}
      />
    );

    const activeTab = screen.getByRole("tab", { name: /active/i });
    expect(activeTab).toHaveAttribute("data-state", "active");
  });

  it("shows Disabled tab as active when showDisabled is true", () => {
    const onFiltersChange = vi.fn();
    const onShowDisabledChange = vi.fn();

    render(
      <Filters
        filters={DEFAULT_FILTERS}
        onFiltersChange={onFiltersChange}
        events={mockEvents}
        showDisabled={true}
        onShowDisabledChange={onShowDisabledChange}
      />
    );

    const disabledTab = screen.getByRole("tab", { name: /disabled/i });
    expect(disabledTab).toHaveAttribute("data-state", "active");
  });

  it("calls onShowDisabledChange(true) when Disabled tab clicked", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    const onShowDisabledChange = vi.fn();

    render(
      <Filters
        filters={DEFAULT_FILTERS}
        onFiltersChange={onFiltersChange}
        events={mockEvents}
        showDisabled={false}
        onShowDisabledChange={onShowDisabledChange}
      />
    );

    const disabledTab = screen.getByRole("tab", { name: /disabled/i });
    await user.click(disabledTab);

    expect(onShowDisabledChange).toHaveBeenCalledWith(true);
  });

  it("calls onShowDisabledChange(false) when Active tab clicked from Disabled view", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    const onShowDisabledChange = vi.fn();

    render(
      <Filters
        filters={DEFAULT_FILTERS}
        onFiltersChange={onFiltersChange}
        events={mockEvents}
        showDisabled={true}
        onShowDisabledChange={onShowDisabledChange}
      />
    );

    const activeTab = screen.getByRole("tab", { name: /active/i });
    await user.click(activeTab);

    expect(onShowDisabledChange).toHaveBeenCalledWith(false);
  });
});
