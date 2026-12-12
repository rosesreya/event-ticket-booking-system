import dotenv from "dotenv";

dotenv.config();

function getRequiredEnv(key: string): string {
  const value = process.env[key];

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

export const env = {
  DB_HOST: getRequiredEnv("DB_HOST"),
  DB_PORT: Number(getRequiredEnv("DB_PORT")),
  DB_NAME: getRequiredEnv("DB_NAME"),
  DB_USER: getRequiredEnv("DB_USER"),
  DB_PASSWORD: getRequiredEnv("DB_PASSWORD"),
};