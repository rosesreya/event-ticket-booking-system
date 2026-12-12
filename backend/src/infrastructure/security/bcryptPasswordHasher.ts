import bcrypt from 'bcrypt';
import type { PasswordHasher } from '../../domain/types.js';

const DEFAULT_SALT_ROUNDS = 10;

export class BcryptPasswordHasher implements PasswordHasher {
  constructor(private readonly saltRounds: number = DEFAULT_SALT_ROUNDS) {
    if (!Number.isInteger(saltRounds) || saltRounds < 4) {
      throw new Error('saltRounds must be an integer greater than or equal to 4');
    }
  }

  async hash(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, this.saltRounds);
  }

  async compare(plainText: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainText, hash);
  }
}