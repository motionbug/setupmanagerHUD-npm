import { describe, expect, it } from "vitest";
import worker, { type _TestEnv as Env } from "./index";

function createEnv(existingEventId: string): Env {
  let disabled = 0;
  let broadcastBody: string | null = null;

  const db = {
    prepare: (sql: string) => ({
      bind: (...values: unknown[]) => ({
        run: async () => {
          if (sql.includes("UPDATE") && values.at(-1) === existingEventId) {
            disabled = Number(values[0]);
          }
          return {
            success: true,
            meta: { changes: values.at(-1) === existingEventId ? 1 : 0 },
          };
        },
        first: async () => {
          if (sql.includes("SELECT 1")) return { "1": 1 };
          const eventId = values.at(-1);
          if (eventId !== existingEventId) return null;
          return { event_id: eventId, is_archived: disabled };
        },
      }),
    }),
  } as unknown as D1Database;

  return {
    DB: db,
    DASHBOARD_ROOM: {
      idFromName: () => ({} as DurableObjectId),
      get: () => ({
        fetch: async (_input: RequestInfo, init?: RequestInit) => {
          broadcastBody = init?.body?.toString() ?? null;
          return new Response(null, { status: 200 });
        },
      } as unknown as DurableObjectStub),
    } as unknown as DurableObjectNamespace,
    ASSETS: {
      fetch: async () => new Response("Not Found", { status: 404 }),
    } as unknown as Fetcher,
    WEBHOOK_TOKEN: "test-token",
    // Route tests exercise handler logic; Access validation is covered in index.test.ts.
    ALLOW_UNAUTHENTICATED_DASHBOARD: "true",
    get _broadcastBody() {
      return broadcastBody;
    },
  } as Env & { _broadcastBody: string | null };
}

describe("record visibility route", () => {
  it("sets real webhook event IDs from the JSON body without putting them in the URL", async () => {
    const eventId =
      "com.jamf.setupmanager.finished:ZJNL260030:1780255355353:178de428-7eee-4f54-9a22-aa7d81ec9729";
    const env = createEnv(eventId);
    const response = await worker.fetch(
      new Request("https://example.com/api/records/visibility", {
        method: "POST",
        body: JSON.stringify({ eventId, hidden: true }),
      }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ eventId, disabled: true });
    expect((env as Env & { _broadcastBody: string | null })._broadcastBody).toContain(
      "record-visibility",
    );
  });

  it("returns 404 when the record event ID is not found", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/api/records/visibility", {
        method: "POST",
        body: JSON.stringify({ eventId: "missing-event", hidden: true }),
      }),
      createEnv("different-event"),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Event not found" });
  });

  it("returns 400 when the requested state is missing", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/api/records/visibility", {
        method: "POST",
        body: JSON.stringify({ eventId: "test-event" }),
      }),
      createEnv("test-event"),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "hidden is required" });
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

  it("does not support the blocker-sensitive disabled route", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/api/events/test-event/disabled", {
        method: "PATCH",
      }),
      createEnv("test-event"),
    );

    expect(response.status).toBe(404);
  });
});
