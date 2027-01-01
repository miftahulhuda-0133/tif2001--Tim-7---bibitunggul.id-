const request = require("supertest");

jest.mock("../config/supabaseAdmin", () => ({
  from: jest.fn(),
  storage: { listBuckets: jest.fn(), from: jest.fn() },
}));
jest.mock("../config/supabaseClient", () => ({
  from: jest.fn(),
  auth: { signInWithPassword: jest.fn(), signUp: jest.fn(), signOut: jest.fn() },
}));
jest.mock("../config/supabase", () => ({
  auth: { getUser: jest.fn() },
}));

const app = require("../app");

describe("API Root, Metadata & 404 Contract (T6 CD Smoke Check)", () => {
  test("GET / mengembalikan status aktif API", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/API Bibit Tanaman/i);
  });

  test("GET /api/meta mengembalikan metadata rilis T6 dan endpoint health check cloud", async () => {
    const res = await request(app).get("/api/meta");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      service: "bibitunggul-api",
      version: "1.0.0",
      sprint: "Sprint 2 - T6",
      deployment: {
        platform: "Vercel Serverless",
        healthCheck: "/api/health",
        databaseHealth: "/api/health/db",
      },
    });
  });

  test("GET /api/tidak-ada mengembalikan HTTP 404 JSON terstruktur", async () => {
    const res = await request(app).get("/api/tidak-ada");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/tidak ditemukan/i);
  });
});
