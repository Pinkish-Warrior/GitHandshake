import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

// The OAuth callback proxy: GitHub redirects here with ?code=...&state=...,
// the route forwards that to the API server and copies the session cookie
// back onto a redirect to the home page.

function callbackRequest(headers: Record<string, string> = {}) {
  return new NextRequest(
    "http://localhost:3000/api/auth/github/callback?code=oauth-code&state=xyz",
    { headers },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/auth/github/callback", () => {
  it("forwards the OAuth code to the server and passes the session cookie back", async () => {
    const serverResponse = new Response(
      JSON.stringify({ status: "authenticated" }),
      {
        headers: {
          "content-type": "application/json",
          "set-cookie": "connect.sid=s%3Anew-session; Path=/; HttpOnly",
        },
      },
    );
    const fetchMock = vi.fn().mockResolvedValue(serverResponse);
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(callbackRequest({ host: "localhost:3000" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/auth/github/callback?code=oauth-code&state=xyz",
      expect.anything(),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
    expect(res.headers.getSetCookie()).toEqual([
      "connect.sid=s%3Anew-session; Path=/; HttpOnly",
    ]);
  });

  it("redirects to the public host behind a proxy, not the internal one", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));

    const res = await GET(
      callbackRequest({
        host: "10.0.0.5:3000",
        "x-forwarded-proto": "https",
        "x-forwarded-host": "githandshake.example.com",
      }),
    );

    expect(res.headers.get("location")).toBe(
      "https://githandshake.example.com/",
    );
  });

  it("still redirects home (without a session) when the server is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );

    const res = await GET(callbackRequest({ host: "localhost:3000" }));

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});
