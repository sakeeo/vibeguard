import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { networkFetch } from "./http.js";

describe("networkFetch", () => {
  it("berfungsi seperti fetch (GET/POST, status, body)", async () => {
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => res.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ method: req.method, body })));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const res = await networkFetch(`http://127.0.0.1:${port}/x`, { method: "POST", body: "halo", headers: { "content-type": "text/plain" } });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ method: "POST", body: "halo" });
    server.close();
  });
});
