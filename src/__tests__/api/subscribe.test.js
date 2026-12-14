import handler from "../../pages/api/subscribe";

jest.mock("../../lib/supabaseAdmin", () => ({
  __esModule: true,
  isSupabaseAdminConfigured: true,
  getSupabaseAdmin: jest.fn(),
}));

jest.mock("../../lib/serverRateLimit", () => ({
  __esModule: true,
  getClientIp: jest.fn(() => "127.0.0.1"),
  consumeRateLimit: jest.fn(() => Promise.resolve(true)),
}));

import { getSupabaseAdmin } from "../../lib/supabaseAdmin";
import { consumeRateLimit } from "../../lib/serverRateLimit";

function createMockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(message) {
      this.body = message;
      return this;
    },
  };
}

describe("POST /api/subscribe", () => {
  afterEach(() => jest.clearAllMocks());

  it("returns 405 for non-POST requests", async () => {
    const res = createMockRes();
    await handler({ method: "GET" }, res);

    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toEqual(["POST"]);
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  it("rejects missing and malformed emails", async () => {
    const res = createMockRes();
    await handler({ method: "POST", body: { email: "not-an-email" } }, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "Enter a valid email address." });
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });

  it("throttles repeated submissions per IP", async () => {
    consumeRateLimit.mockResolvedValueOnce(false);
    const res = createMockRes();

    await handler({ method: "POST", body: { email: "new@example.com" } }, res);

    expect(res.statusCode).toBe(429);
    expect(getSupabaseAdmin).not.toHaveBeenCalled();
  });

  it("inserts a new email with the service role after validation", async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    getSupabaseAdmin.mockReturnValue({
      from: jest.fn(() => ({ insert })),
    });
    const res = createMockRes();

    await handler({ method: "POST", body: { email: "new@example.com" } }, res);

    expect(getSupabaseAdmin).toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      message: "Thanks! Your subscription is confirmed.",
    });
    expect(insert).toHaveBeenCalledWith([{ email: "new@example.com" }]);
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  it("returns the same success response for duplicate emails", async () => {
    getSupabaseAdmin.mockReturnValue({
      from: jest.fn(() => ({
        insert: jest.fn().mockResolvedValue({
          error: { code: "23505", message: "duplicate key" },
        }),
      })),
    });
    const res = createMockRes();

    await handler(
      { method: "POST", body: { email: "existing@example.com" } },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      message: "Thanks! Your subscription is confirmed.",
    });
  });

  it("returns 500 when the insert fails unexpectedly", async () => {
    getSupabaseAdmin.mockReturnValue({
      from: jest.fn(() => ({
        insert: jest
          .fn()
          .mockResolvedValue({ error: { code: "OTHER", message: "DB error" } }),
      })),
    });
    const res = createMockRes();

    await handler({ method: "POST", body: { email: "fail@example.com" } }, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      error: "Subscription failed. Please try again later.",
    });
  });
});
