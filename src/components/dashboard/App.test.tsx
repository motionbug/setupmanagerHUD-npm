import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { TooltipProvider } from "@/components/ui/tooltip";

// Mock sonner toast (must be before App import)
vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
  Toaster: () => null,
}));

// Mock the WebSocket hook to provide controlled test data
vi.mock("@/hooks/useWebSocket", () => ({
  useWebSocket: () => ({
    connected: true,
    events: [
      {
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
      },
    ],
    stats: {
      total: 1,
      started: 0,
      finished: 1,
      avgDuration: 60,
      successRate: 100,
      devices: 1,
      lastEventTime: Date.now(),
    },
    health: { status: "healthy" as const },
  }),
}));

describe("App - Optimistic UI and Rollback (UI-04, UI-05)", () => {
  let mockToastError: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
    // Get reference to mocked toast.error
    const { toast } = await import("sonner");
    mockToastError = toast.error as any;
  });

  it("removes event from view immediately on disable click (optimistic UI)", async () => {
    const user = userEvent.setup();

    // Mock delayed disable response to verify optimistic behavior
    (global.fetch as any).mockImplementation((url: string) => {
      if (url.includes("/api/config")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            version: "1.0.0",
            latestVersion: null,
            updateAvailable: false,
            appTitle: "Test HUD",
            logoUrl: null,
          }),
        });
      }
      if (url === "/api/records/visibility") {
        // Delay response to verify UI updates before API completes
        return new Promise((resolve) =>
          setTimeout(() => resolve({ ok: true, json: () => Promise.resolve({}) }), 200)
        );
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(
      <TooltipProvider>
        <App />
      </TooltipProvider>
    );

    // Wait for initial render
    await waitFor(() => expect(screen.getByText("TEST001")).toBeInTheDocument());

    // Click disable button
    const disableButton = screen.getByRole("button", { name: /disable/i });
    await user.click(disableButton);

    // Row should be visually hidden immediately (opacity-0) before API response
    // The element stays in DOM but becomes invisible via CSS transition
    await waitFor(() => {
      const row = screen.getByText("TEST001").closest("tr");
      expect(row).toHaveClass("opacity-0");
    }, { timeout: 100 });
  });

  it("removes row from view after successful disable", async () => {
    const user = userEvent.setup();

    // Mock successful disable
    (global.fetch as any).mockImplementation((url: string) => {
      if (url.includes("/api/config")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            version: "1.0.0",
            latestVersion: null,
            updateAvailable: false,
            appTitle: "Test HUD",
            logoUrl: null,
          }),
        });
      }
      if (url === "/api/records/visibility") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(
      <TooltipProvider>
        <App />
      </TooltipProvider>
    );

    await waitFor(() => expect(screen.getByText("TEST001")).toBeInTheDocument());

    const disableButton = screen.getByRole("button", { name: /disable/i });
    await user.click(disableButton);

    // Row should eventually disappear
    await waitFor(() => {
      expect(screen.queryByText("TEST001")).not.toBeInTheDocument();
    });
  });

  it("shows error toast and restores row on disable failure", async () => {
    const user = userEvent.setup();

    // Mock failed disable
    (global.fetch as any).mockImplementation((url: string) => {
      if (url.includes("/api/config")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            version: "1.0.0",
            latestVersion: null,
            updateAvailable: false,
            appTitle: "Test HUD",
            logoUrl: null,
          }),
        });
      }
      if (url === "/api/records/visibility") {
        return Promise.resolve({ ok: false, status: 500 });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(
      <TooltipProvider>
        <App />
      </TooltipProvider>
    );

    await waitFor(() => expect(screen.getByText("TEST001")).toBeInTheDocument());

    const disableButton = screen.getByRole("button", { name: /disable/i });
    await user.click(disableButton);

    // Wait for API call to fail and rollback
    await waitFor(() => {
      // Row should still be visible after rollback
      expect(screen.getByText("TEST001")).toBeInTheDocument();
      // Toast error should be called
      expect(mockToastError).toHaveBeenCalledWith(
        "Disable failed",
        expect.objectContaining({
          description: expect.stringContaining("Could not disable this enrollment"),
        })
      );
    });
  });

  it("shows enable-specific error message when enabling fails", async () => {
    const user = userEvent.setup();

    // Mock disabled events fetch
    (global.fetch as any).mockImplementation((url: string) => {
      if (url.includes("/api/config")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            version: "1.0.0",
            latestVersion: null,
            updateAvailable: false,
            appTitle: "Test HUD",
            logoUrl: null,
          }),
        });
      }
      if (url === "/api/records?state=hidden") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([
            {
              eventId: "disabled-event-1",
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
                serialNumber: "DISABLED001",
                setupManagerVersion: "2.0.0",
              },
            },
          ]),
        });
      }
      if (url === "/api/records/visibility") {
        return Promise.resolve({ ok: false, status: 500 });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(
      <TooltipProvider>
        <App />
      </TooltipProvider>
    );

    // Switch to disabled view
    await waitFor(() => expect(screen.getByRole("tab", { name: /disabled/i })).toBeInTheDocument());
    const disabledTab = screen.getByRole("tab", { name: /disabled/i });
    await user.click(disabledTab);

    // Wait for disabled events to load
    await waitFor(() => expect(screen.getByText("DISABLED001")).toBeInTheDocument());

    // Click enable button
    const enableButton = screen.getByRole("button", { name: /enable/i });
    await user.click(enableButton);

    // Wait for API call to fail and rollback
    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "Enable failed",
        expect.objectContaining({
          description: expect.stringContaining("Could not enable this enrollment"),
        })
      );
    }, { timeout: 3000 });
  });

  it("keeps eventId and blocker-sensitive words out of the disable request URL", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });

    (global.fetch as any).mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes("/api/config")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            version: "1.0.0",
            latestVersion: null,
            updateAvailable: false,
            appTitle: "Test HUD",
            logoUrl: null,
          }),
        });
      }
      if (url === "/api/records/visibility") {
        fetchSpy(url, init);
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(
      <TooltipProvider>
        <App />
      </TooltipProvider>
    );

    await waitFor(() => expect(screen.getByText("TEST001")).toBeInTheDocument());

    const disableButton = screen.getByRole("button", { name: /disable/i });
    await user.click(disableButton);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
    });

    const [callUrl, init] = fetchSpy.mock.calls[0];
    expect(callUrl).toBe("/api/records/visibility");
    expect(callUrl).not.toContain("/events/");
    expect(callUrl).not.toContain("disabled");
    expect(init).toEqual(expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId: "test-event-1", hidden: true }),
    }));
  });
});
