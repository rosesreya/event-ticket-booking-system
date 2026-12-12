export type UserRole = 'USER' | 'ADMIN';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

export type UserProfile = Omit<UserRecord, 'passwordHash'>;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
}

export interface UserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(user: Omit<UserRecord, 'id' | 'createdAt'>): Promise<UserRecord>;
}