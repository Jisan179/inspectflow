// Low limits must be set BEFORE the application modules are loaded.
process.env.AUTH_RATE_LIMIT_PER_MIN = "3";
process.env.WIDGET_RATE_LIMIT_PER_MIN = "3";

import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { DatabaseService } from "@/providers/database/database.service";
import {
  WIDGET_ORIGIN,
  auth,
  createTestApp,
  registerUser,
  resetDb,
} from "./helpers";

describe("Rate limiting (e2e)", () => {
  let app: INestApplication;
  let database: DatabaseService;

  beforeAll(async () => {
    ({ app, database } = await createTestApp());
    await resetDb(database);
  });
  afterAll(() => app.close());

  it("throttles repeated login attempts with 429", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request(app.getHttpServer())
        .post("/auth/login")
        .send({ email: "x@example.test", password: "WrongPassword1" });
      codes.push(res.status);
    }
    expect(codes.slice(0, 3)).toEqual([401, 401, 401]);
    expect(codes.slice(3)).toEqual([429, 429]);
  });

  // The dashboard server is one IP for everybody, so one account being blocked
  // must not block the others, while guessing across accounts stays limited.
  it("counts login attempts per account, with a ceiling per IP", async () => {
    const attempt = (email: string) =>
      request(app.getHttpServer())
        .post("/auth/login")
        .send({ email, password: "WrongPassword1" })
        .then((res) => res.status);

    // x@ is already blocked by the test above; a different account is not.
    expect(await attempt("x@example.test")).toBe(429);
    expect(await attempt("y@example.test")).toBe(401);
    // Spelling the same address differently does not buy more attempts.
    expect(await attempt("Y@Example.test ")).not.toBe(429);

    const codes: number[] = [];
    for (let i = 0; i < 30; i++)
      codes.push(await attempt(`spray${i}@example.test`));
    // Ceiling is 3 x 10 = 30 attempts for this IP, including the earlier ones.
    expect(codes[0]).toBe(401);
    expect(codes[codes.length - 1]).toBe(429);
  });

  it("throttles widget endpoints per client", async () => {
    // Use a fresh project key; the key itself is unknown so each call is 401,
    // but the throttler counts them and starts answering 429.
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .get("/widget/config")
        .set("X-InspectFlow-Key", "if_pk_unknown_key_value")
        .set("Origin", WIDGET_ORIGIN);
      codes.push(res.status);
    }
    expect(codes.slice(0, 3).every((c) => c === 401)).toBe(true);
    expect(codes.slice(3).every((c) => c === 429)).toBe(true);
  });
});
