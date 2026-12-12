import type { PasswordHasher, RegisterInput, UserProfile, UserStore } from './types.js';

export class AuthService {
  constructor(
    private readonly userStore: UserStore,
    private readonly passwordHasher: PasswordHasher
  ) {}

  async register(input: RegisterInput): Promise<UserProfile> {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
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