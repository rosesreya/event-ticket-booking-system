
import dotenv from "dotenv";

dotenv.config();

function getRequiredEnv(key: string): string {
  const value = process.env[key];

  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value.trim();
}

const dbPort = Number(getRequiredEnv("DB_PORT"));

if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
  throw new Error("DB_PORT must be a valid port number");
}

export const env = {
  DB_HOST: getRequiredEnv("DB_HOST"),
  DB_PORT: dbPort,
  DB_NAME: getRequiredEnv("DB_NAME"),
  DB_USER: getRequiredEnv("DB_USER"),
  DB_PASSWORD: getRequiredEnv("DB_PASSWORD"),
  JWT_SECRET: getRequiredEnv("JWT_SECRET"),
};
