import request from "supertest";
import app from "../../src/app";
import { pool } from "../../src/db/pool";

describe("Health endpoints", () => {
  afterAll(async () => {
    await pool.end();
  });

  it("should confirm that the API is running", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
  });

  it("should confirm that the database is available", async () => {
    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
  });
});