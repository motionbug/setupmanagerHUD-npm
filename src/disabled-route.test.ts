import { describe, expect, it } from "vitest";
import worker, { type _TestEnv as Env } from "./index";

function createEnv(existingEventId: string): Env {
  let disabled = 0;

  const db = {
    prepare: (sql: string) => ({
      bind: (eventId: string) => ({
        run: async () => ({
          success: true,
          meta: { changes: eventId === existingEventId ? 1 : 0 },
        }),
        first: async () => {
          if (sql.includes("SELECT 1")) return { "1": 1 };
          if (eventId !== existingEventId) return null;
          disabled = disabled === 1 ? 0 : 1;
          return { event_id: eventId, is_archived: disabled };
        },
      }),
    }),
  } as unknown as D1Database;

  return {
    DB: db,
    DASHBOARD_ROOM: {
      idFromName: () => ({} as DurableObjectId),
      get: () => ({ fetch: async () => new Response(null, { status: 200 }) } as unknown as DurableObjectStub),
    } as unknown as DurableObjectNamespace,
    ASSETS: {
      fetch: async () => new Response("Not Found", { status: 404 }),
    } as unknown as Fetcher,
    WEBHOOK_TOKEN: "test-token",
  } as Env;
}

describe("disabled route", () => {
  it("disables real webhook event IDs that are encoded in the URL path", async () => {
    const eventId =
      "com.jamf.setupmanager.finished:ZJNL260030:1780255355353:178de428-7eee-4f54-9a22-aa7d81ec9729";
    const response = await worker.fetch(
      new Request(
        `https://example.com/api/events/${encodeURIComponent(eventId)}/disabled`,
        { method: "PATCH" },
      ),
      createEnv(eventId),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ eventId, disabled: true });
  });

  it("returns 404 when the disabled event ID is not found", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/api/events/missing-event/disabled", {
        method: "PATCH",
      }),
      createEnv("different-event"),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Event not found" });
  });

  it("does not support the old archive route", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/api/events/test-event/archive", {
        method: "PATCH",
      }),
      createEnv("test-event"),
    );

    expect(response.status).toBe(404);
  });
});
