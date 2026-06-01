import * as React from "react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { KpiCards } from "./KpiCards";
import { EventsTable } from "./EventsTable";
import { EventsChart } from "./EventsChart";
import { ActionsChart } from "./ActionsChart";
import { Filters } from "./Filters";
import { ConnectionStatus } from "./ConnectionStatus";
import { ThemeToggle } from "./ThemeToggle";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import type { FilterState, StoredEvent } from "@/types";
import { isFinishedWebhook, hasFailedActions, EVENT_STARTED, EVENT_FINISHED, TIME_RANGE_MS } from "@/types";

type AppConfig = {
  version: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  appTitle: string;
  logoUrl: string | null;
};

export function App() {
  const { connected, events: wsEvents, stats, health } = useWebSocket();
  const [config, setConfig] = React.useState<AppConfig | null>(null);
  const [showDisabled, setShowDisabled] = React.useState(false);
  const [disabledEvents, setDisabledEvents] = React.useState<StoredEvent[]>([]);
  const [disablingIds, setDisablingIds] = React.useState<Set<string>>(new Set());
  const [hiddenEventIds, setHiddenEventIds] = React.useState<Set<string>>(new Set());
  const [filters, setFilters] = React.useState<FilterState>({
    eventType: "all",
    macOSVersion: "",
    model: "",
    timeRange: "all",
    search: "",
  });

  // Fetch disabled events when showDisabled is true
  React.useEffect(() => {
    if (showDisabled) {
      fetch("/api/records?state=hidden")
        .then((res) => {
          if (!res.ok) throw new Error(`Events fetch failed: ${res.status}`);
          return res.json();
        })
        .then((data) => setDisabledEvents(data as StoredEvent[]))
        .catch((err) => {
          console.warn("Failed to load disabled events:", err.message);
          setDisabledEvents([]);
        });
    }
  }, [showDisabled]);

  // Use WebSocket events for active view, fetched events for disabled view.
  // Filter out hidden events disabled from the active view.
  const events = showDisabled
    ? disabledEvents
    : wsEvents.filter((e) => !hiddenEventIds.has(e.eventId));

  React.useEffect(() => {
    fetch("/api/config")
      .then((res) => {
        if (!res.ok) throw new Error(`Config fetch failed: ${res.status}`);
        return res.json();
      })
      .then((data) => setConfig(data as AppConfig))
      .catch((err) => {
        console.warn("Failed to load config, using defaults:", err.message);
      });
  }, []);

  const handleDisableToggle = React.useCallback(
    async (eventId: string, originalIndex: number) => {
      // Store reference to event for potential rollback BEFORE any state changes
      const currentEvents = showDisabled ? disabledEvents : wsEvents;
      const removedEvent = currentEvents.find((e) => e.eventId === eventId);

      // Mark row as changing immediately — triggers CSS fade transition
      setDisablingIds((prev) => new Set(prev).add(eventId));

      // Start API call immediately (don't await yet)
      const apiPromise = fetch("/api/records/visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, hidden: !showDisabled }),
      });

      // Delay visual removal by 200ms to let CSS fade complete
      await new Promise((resolve) => setTimeout(resolve, 200));

      // Now hide/remove the event from the visible array
      if (showDisabled) {
        setDisabledEvents((prev) => prev.filter((e) => e.eventId !== eventId));
      } else {
        setHiddenEventIds((prev) => new Set(prev).add(eventId));
      }

      try {
        const res = await apiPromise;

        if (!res.ok) {
          throw new Error(`Disable request failed: ${res.status}`);
        }

        // Success — clean up disablingIds and handle view transition
        setDisablingIds((prev) => {
          const next = new Set(prev);
          next.delete(eventId);
          return next;
        });

        // If we enabled from disabled view, unhide it in active view
        if (showDisabled) {
          setHiddenEventIds((prev) => {
            const next = new Set(prev);
            next.delete(eventId);
            return next;
          });
        }
      } catch {
        // Rollback: re-insert event at original position
        if (removedEvent) {
          if (showDisabled) {
            setDisabledEvents((prev) => {
              const updated = [...prev];
              updated.splice(originalIndex, 0, removedEvent);
              return updated;
            });
          } else {
            setHiddenEventIds((prev) => {
              const next = new Set(prev);
              next.delete(eventId);
              return next;
            });
          }
        }

        // Clean up disablingIds on failure
        setDisablingIds((prev) => {
          const next = new Set(prev);
          next.delete(eventId);
          return next;
        });

        // Show error toast
        const action = showDisabled ? "Enable" : "Disable";
        toast.error(`${action} failed`, {
          description: `Could not ${action.toLowerCase()} this enrollment. Please try again.`,
        });
      }
    },
    [showDisabled, disabledEvents, wsEvents]
  );

  const filteredEvents = React.useMemo(() => {
    return events.filter((event) => {
      const payload = event.payload;

      if (filters.eventType === "started" && payload.event !== EVENT_STARTED) {
        return false;
      }
      if (filters.eventType === "finished" && payload.event !== EVENT_FINISHED) {
        return false;
      }
      if (filters.eventType === "failed") {
        if (!isFinishedWebhook(payload)) {
          return false;
        }
        if (!hasFailedActions(payload.enrollmentActions)) {
          return false;
        }
      }

      if (filters.macOSVersion && !payload.macOSVersion.includes(filters.macOSVersion)) {
        return false;
      }

      if (filters.model && !payload.modelName.toLowerCase().includes(filters.model.toLowerCase())) {
        return false;
      }

      if (filters.timeRange !== "all") {
        const now = Date.now();
        if (now - event.timestamp > TIME_RANGE_MS[filters.timeRange]) {
          return false;
        }
      }

      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        const userID = isFinishedWebhook(payload) ? payload.userEntry?.userID : undefined;
        const computerName = isFinishedWebhook(payload) ? payload.computerName : undefined;
        const searchableFields = [
          payload.serialNumber,
          payload.modelName,
          computerName,
          payload.macOSVersion,
          userID,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!searchableFields.includes(searchLower)) {
          return false;
        }
      }

      return true;
    });
  }, [events, filters]);

  if (!connected && events.length === 0) {
    return (
      <div className="min-h-screen bg-canvas">
        <Header
          connected={false}
          appTitle={config?.appTitle || "Setup Manager HUD"}
          logoUrl={config?.logoUrl || null}
        />
        <main className="mx-auto max-w-[1600px] px-6 py-8">
          {health.status === "degraded" && <HealthWarning health={health} />}
          <DashboardSkeleton />
        </main>
        <VersionBadge config={config} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <Header
        connected={connected}
        appTitle={config?.appTitle || "Setup Manager HUD"}
        logoUrl={config?.logoUrl || null}
      />
      <main className="mx-auto max-w-[1600px] px-6 py-8">
        <div className="space-y-8">
          {health.status === "degraded" && <HealthWarning health={health} />}

          {/* Pipeline Stats */}
          <KpiCards
            started={stats.started}
            finished={stats.finished}
            avgDuration={stats.avgDuration}
            failedActions={stats.failedActions}
            successRate={stats.successRate}
            total={stats.total}
            onFailedActionsClick={() => setFilters((f) => ({ ...f, eventType: "failed" }))}
          />

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="panel">
              <div className="panel-header flex items-center justify-between">
                <span className="section-title">Enrollment Outcomes</span>
              </div>
              <div className="panel-body">
                <EventsChart events={filteredEvents} embedded />
              </div>
            </div>
            <div className="panel">
              <div className="panel-header flex items-center justify-between">
                <span className="section-title">Action Quality</span>
              </div>
              <div className="panel-body">
                <ActionsChart events={filteredEvents} embedded />
              </div>
            </div>
          </div>

          {/* Events Section */}
          <div className="panel">
            <div className="panel-header flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <span className="section-title">Recent Events</span>
              <Filters
                filters={filters}
                onFiltersChange={setFilters}
                events={events}
                showDisabled={showDisabled}
                onShowDisabledChange={setShowDisabled}
              />
            </div>
            <div className="p-0">
              <EventsTable
                events={filteredEvents}
                showDisabled={showDisabled}
                disablingIds={disablingIds}
                onDisableToggle={handleDisableToggle}
              />
            </div>
          </div>
        </div>
      </main>
      <PoweredByJamf />
      <VersionBadge config={config} />
    </div>
  );
}

function HealthWarning({
  health,
}: {
  health: {
    status: "unknown" | "healthy" | "degraded";
    d1?: string;
    durableObjects?: string;
  };
}) {
  return (
    <div className="mb-6 rounded-xl border border-status-warning/40 bg-status-warning/10 px-5 py-4 text-base text-ink">
      <div className="font-semibold text-status-warning">Storage configuration needs attention</div>
      <div className="mt-1 text-ink-muted">
        D1 is {health.d1 || "unknown"} and Durable Objects are{" "}
        {health.durableObjects || "unknown"}. Check the Worker bindings and D1
        migrations before relying on live history.
      </div>
    </div>
  );
}

function Header({
  connected,
  appTitle,
  logoUrl,
}: {
  connected: boolean;
  appTitle: string;
  logoUrl: string | null;
}) {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-edge bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-6">
        <div className="flex items-center gap-3">
          {logoUrl && (
            <img
              src={logoUrl}
              alt="Logo"
              className="h-8 w-auto"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{appTitle}</h1>
          <div className="ml-2">
            <ConnectionStatus connected={connected} />
          </div>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-32 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <Skeleton className="h-[500px] rounded-xl" />
    </div>
  );
}

function PoweredByJamf() {
  return (
    <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-edge bg-surface/90 px-4 py-2 text-sm font-medium text-ink-muted backdrop-blur shadow-sm">
      <span className="inline-flex items-center gap-2">
        Powered by Jamf
        <img
          src="/jamf-icon-white.svg"
          alt="Jamf"
          className="hidden h-4 w-auto dark:block"
        />
        <img
          src="/jamf-icon-dark.svg"
          alt="Jamf"
          className="block h-4 w-auto dark:hidden"
        />
      </span>
    </div>
  );
}

function VersionBadge({ config }: { config: AppConfig | null }) {
  if (!config) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 rounded-xl border border-edge bg-surface/90 px-4 py-2 text-sm font-medium text-ink-muted backdrop-blur shadow-sm">
      <span className="inline-flex items-center gap-2">
        v{config.version}
        {config.updateAvailable && config.latestVersion && (
          <>
            <span className="text-ink-ghost">|</span>
            <span className="text-status-warning">
              Update available:{" "}
              <a
                href="https://www.npmjs.com/package/@motionbug/setupmanagerhud-core"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold hover:underline"
              >
                v{config.latestVersion}
              </a>
            </span>
          </>
        )}
      </span>
    </div>
  );
}
