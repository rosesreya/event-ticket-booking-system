import { DuplicateEmailError, UnauthorizedError, ValidationError } from './errors.js';
import type {
  LoginInput,
  LoginResult,
  PasswordHasher,
  RegisterInput,
  TokenGenerator,
  UserProfile,
  UserRecord,
  UserStore,
} from './types.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHITESPACE_REGEX = /\s/;
const UPPERCASE_REGEX = /[A-Z]/;
const LOWERCASE_REGEX = /[a-z]/;
const DIGIT_REGEX = /[0-9]/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;
const MIN_PASSWORD_LENGTH = 8;

function normalizeOptionalField(value?: string | null): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validatePassword(password: string): void {
  if (WHITESPACE_REGEX.test(password)) {
    throw new ValidationError('Password must not contain whitespace');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ValidationError('Password must be at least 8 characters long');
  }
  if (!UPPERCASE_REGEX.test(password)) {
    throw new ValidationError('Password must contain at least one uppercase letter');
  }
  if (!LOWERCASE_REGEX.test(password)) {
    throw new ValidationError('Password must contain at least one lowercase letter');
  }
  if (!DIGIT_REGEX.test(password)) {
    throw new ValidationError('Password must contain at least one digit');
  }
  if (!SPECIAL_CHAR_REGEX.test(password)) {
    throw new ValidationError('Password must contain at least one special character');
  }
}

function toUserProfile(user: UserRecord): UserProfile {
  const { passwordHash: _omitted, ...profile } = user;
  return profile;
}

export class AuthService {
  constructor(
    private readonly userStore: UserStore,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenGenerator: TokenGenerator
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

    validatePassword(input.password);

    const existingUser = await this.userStore.findByEmail(email);
    if (existingUser) {
      throw new DuplicateEmailError();
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const phoneNumber = normalizeOptionalField(input.phoneNumber);
    const address = normalizeOptionalField(input.address);

    const created = await this.userStore.create({
      name,
      email,
      passwordHash,
      role: 'USER',
      phoneNumber,
      address,
    });

    return toUserProfile(created);
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.userStore.findByEmail(normalizedEmail);

    if (!user) {
      throw new UnauthorizedError();
    }

    const isValid = await this.passwordHasher.compare(input.password, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedError();
    }

    const profile = toUserProfile(user);
    const accessToken = await this.tokenGenerator.generateAccessToken({
      sub: profile.id,
      role: profile.role,
      email: profile.email,
    });

    return {
      user: profile,
      accessToken,
    };
  }
}