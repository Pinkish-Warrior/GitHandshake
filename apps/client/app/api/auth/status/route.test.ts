import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

// Regression tests for PR #40: when the Render free-tier server is cold-starting
// it answers with plain-text 429/503 bodies. Calling res.json() on those threw
// `SyntaxError: Unexpected token 'T', "Too Many Requests"` and the route 500'd.

function request(cookie?: string) {
  return new NextRequest("http://localhost:3000/api/auth/status", {
    headers: cookie ? { cookie } : {},
  });
}

function mockServer(response: Response | Error) {
  const fetchMock =
    response instanceof Error
      ? vi.fn().mockRejectedValue(response)
      : vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/auth/status", () => {
  it("passes an authenticated session through from the server", async () => {
    const body = {
      status: "authenticated",
      user: { id: 583231, github_username: "octocat" },
    };
    const fetchMock = mockServer(Response.json(body));

    const res = await GET(request("connect.sid=abc123"));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/auth/status",
      { headers: { cookie: "connect.sid=abc123" } },
    );
  });

  it.each([
    [429, "Too Many Requests"],
    [503, "Service Unavailable"],
  ])(
    "treats a plain-text %i during a cold start as unauthenticated instead of crashing",
    async (status, text) => {
      mockServer(
        new Response(text, {
          status,
          headers: { "content-type": "text/plain" },
        }),
      );

      const res = await GET(request());

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: "unauthenticated" });
    },
  );

  it("does not parse a 200 that isn't JSON (e.g. an HTML error page from a proxy)", async () => {
    mockServer(
      new Response("<html>Bad gateway</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );

    const res = await GET(request());

    expect(await res.json()).toEqual({ status: "unauthenticated" });
  });

  it("treats an unreachable server as unauthenticated", async () => {
    mockServer(new TypeError("fetch failed"));

    const res = await GET(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "unauthenticated" });
  });
});
