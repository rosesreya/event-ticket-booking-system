
import express from "express";
import { pool } from "./db/pool";
const app = express();

// Middleware to parse incoming JSON request bodies
app.use(express.json());

// Basic health-check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "Event Ticket Booking API is running"
  });
});

app.get("/health/ready", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.status(200).json({
      status: "success",
      message: "Application and database are ready",
    });
  } catch (error) {
    console.error("Database readiness check failed:", error);

    res.status(503).json({
      status: "error",
      message: "Database is unavailable",
    });
  }
});

export default app;
