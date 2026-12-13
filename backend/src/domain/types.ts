export type UserRole = 'USER' | 'ADMIN';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phoneNumber: string | null;
  address: string | null;
  createdAt: Date;
}

export type UserProfile = Omit<UserRecord, 'passwordHash'>;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phoneNumber?: string | null;
  address?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
  compare(plainText: string, hash: string): Promise<boolean>;
}

export interface UserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(user: Omit<UserRecord, 'id' | 'createdAt'>): Promise<UserRecord>;
}

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export interface TokenGenerator {
  generateAccessToken(payload: AccessTokenPayload): Promise<string> | string;
}
export interface LoginResult {
  user: UserProfile;
  accessToken: string;
}
export interface TokenVerifier {
  verifyAccessToken(token: string): Promise<AccessTokenPayload> | AccessTokenPayload;
}