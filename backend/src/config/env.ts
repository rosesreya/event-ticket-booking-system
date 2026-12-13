
import dotenv from 'dotenv';

dotenv.config();

function getRequiredEnv(key: string): string {
  const value = process.env[key];

  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value.trim();
}

interface Environment {
  DATABASE_URL?: string;
  DB_HOST?: string;
  DB_PORT?: number;
  DB_NAME?: string;
  DB_USER?: string;
  DB_PASSWORD?: string;
  JWT_SECRET: string;
}

const databaseUrl = process.env.DATABASE_URL?.trim();

let databaseConfig: Pick<
  Environment,
  'DATABASE_URL' | 'DB_HOST' | 'DB_PORT' | 'DB_NAME' | 'DB_USER' | 'DB_PASSWORD'
>;

if (databaseUrl) {
  databaseConfig = {
    DATABASE_URL: databaseUrl,
  };
} else {
  const dbPort = Number(getRequiredEnv('DB_PORT'));

  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
    throw new Error('DB_PORT must be a valid port number');
  }

  databaseConfig = {
    DB_HOST: getRequiredEnv('DB_HOST'),
    DB_PORT: dbPort,
    DB_NAME: getRequiredEnv('DB_NAME'),
    DB_USER: getRequiredEnv('DB_USER'),
    DB_PASSWORD: getRequiredEnv('DB_PASSWORD'),
  };
}

export const env: Environment = {
  ...databaseConfig,
  JWT_SECRET: getRequiredEnv('JWT_SECRET'),
};
