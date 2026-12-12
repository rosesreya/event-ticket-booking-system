import type { PasswordHasher, RegisterInput, UserProfile, UserStore } from './types.js';
import { ValidationError } from './errors.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthService {
  constructor(
    private readonly userStore: UserStore,
    private readonly passwordHasher: PasswordHasher
  ) {}

  async register(input: RegisterInput): Promise<UserProfile> {
    const name = input.name.trim();
    if (!name) {
      throw new ValidationError('Name is required');
    }
    const email = input.email.trim().toLowerCase();
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new ValidationError('Invalid email address');
    }
    const passwordHash = await this.passwordHasher.hash(input.password);

    const created = await this.userStore.create({
      name,
      email,
      passwordHash,
      role: 'USER',
    });

    const { passwordHash: _omitted, ...profile } = created;
    return profile;
  }
}