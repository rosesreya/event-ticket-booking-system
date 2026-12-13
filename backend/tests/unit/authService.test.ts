
import { AuthService } from '../../src/domain/authService.js';
import {
  DuplicateEmailError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors.js';

import type {
  AccessTokenPayload,
  PasswordHasher,
  TokenGenerator,
  UserRecord,
  UserStore,
} from '../../src/domain/types.js';

function createFakeUserStore(initialUsers: UserRecord[] = []) {
  const users: UserRecord[] = initialUsers.map((user) => ({ ...user }));
  const createdUsers: Array<Omit<UserRecord, 'id' | 'createdAt'>> = [];
  let seq = 1;

  const store: UserStore = {
    async findByEmail(email) {
      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = users.find(
        (user) => user.email.trim().toLowerCase() === normalizedEmail
      );

      return existingUser ? { ...existingUser } : null;
    },

    async create(data) {
      const created: UserRecord = {
        ...data,
        id: `usr-${seq++}`,
        createdAt: new Date('2026-12-12T20:28:00+05:30'),
      };

      users.push({ ...created });
      createdUsers.push({ ...data });

      return created;
    },
  };

  return { store, users, createdUsers };
}

function createFakeHasher(): PasswordHasher & {
  hash: jest.Mock<Promise<string>, [string]>;
  compare: jest.Mock<Promise<boolean>, [string, string]>;
} {
  return {
    hash: jest.fn(async (plainText: string) => `hashed:${plainText}`),

    compare: jest.fn(
      async (plainText: string, hash: string) => hash === `hashed:${plainText}`
    ),
  };
}

function createFakeTokenGenerator(): TokenGenerator & {
  generateAccessToken: jest.Mock<string, [AccessTokenPayload]>;
} {
  return {
    generateAccessToken: jest.fn(
      (payload: AccessTokenPayload) =>
        `token:${payload.sub}:${payload.role}:${payload.email}`
    ),
  };
}

describe('AuthService - Basic Registration', () => {
  it('registers a user with trimmed name, lowercase email, hashed password, USER role, and omits passwordHash', async () => {
    const { store, createdUsers } = createFakeUserStore();
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    const profile = await service.register({
      name: '  Sreya Rose  ',
      email: '  Sreya.Rose@Example.COM  ',
      password: 'Password123!',
    });

    expect(hasher.hash).toHaveBeenCalledTimes(1);
    expect(hasher.hash).toHaveBeenCalledWith('Password123!');

    expect(createdUsers).toHaveLength(1);

    expect(createdUsers[0]).toEqual({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: 'hashed:Password123!',
      role: 'USER',
      phoneNumber: null,
      address: null,
    });

    expect(profile.id).toBe('usr-1');
    expect(profile.name).toBe('Sreya Rose');
    expect(profile.email).toBe('sreya.rose@example.com');
    expect(profile.role).toBe('USER');
    expect('passwordHash' in profile).toBe(false);
  });

  it.each(['', '   '])(
    'rejects blank name %j with ValidationError without hashing or persisting',
    async (blankName) => {
      const { store, createdUsers } = createFakeUserStore();
      const hasher = createFakeHasher();
      const tokenGenerator = createFakeTokenGenerator();

      const service = new AuthService(store, hasher, tokenGenerator);

      await expect(
        service.register({
          name: blankName,
          email: 'ananya@example.com',
          password: 'Password123!',
        })
      ).rejects.toThrow(ValidationError);

      expect(hasher.hash).not.toHaveBeenCalled();
      expect(createdUsers).toHaveLength(0);
    }
  );

  it.each([
    '',
    '   ',
    'sreya.example.com',
    'sreya@',
    '@example.com',
    'sreya@domain',
    'sreya rose@example.com',
  ])(
    'rejects invalid email %j with ValidationError without hashing or persisting',
    async (invalidEmail) => {
      const { store, createdUsers } = createFakeUserStore();
      const hasher = createFakeHasher();
      const tokenGenerator = createFakeTokenGenerator();

      const service = new AuthService(store, hasher, tokenGenerator);

      await expect(
        service.register({
          name: 'Sreya Rose',
          email: invalidEmail,
          password: 'Password123!',
        })
      ).rejects.toThrow(ValidationError);

      expect(hasher.hash).not.toHaveBeenCalled();
      expect(createdUsers).toHaveLength(0);
    }
  );

  it.each(['Password123!', 'Pass123!', 'Sreya@2026#'])(
    'accepts valid password %j without altering it',
    async (validPassword) => {
      const { store, createdUsers } = createFakeUserStore();
      const hasher = createFakeHasher();
      const tokenGenerator = createFakeTokenGenerator();

      const service = new AuthService(store, hasher, tokenGenerator);

      await service.register({
        name: 'Sreya Rose',
        email: 'sreya.rose@example.com',
        password: validPassword,
      });

      expect(hasher.hash).toHaveBeenCalledWith(validPassword);
      expect(createdUsers).toHaveLength(1);
    }
  );

  it.each([
    'Pass 123!',
    ' Password123!',
    'Password123! ',
    'Pass\t123!',
    'Pass\n123!',
    'Pass1!',
    'password123!',
    'PASSWORD123!',
    'Password!@#',
    'Password123',
  ])(
    'rejects invalid password %j with ValidationError without hashing or persisting',
    async (invalidPassword) => {
      const { store, createdUsers } = createFakeUserStore();
      const hasher = createFakeHasher();
      const tokenGenerator = createFakeTokenGenerator();

      const service = new AuthService(store, hasher, tokenGenerator);

      await expect(
        service.register({
          name: 'Sreya Rose',
          email: 'sreya.rose@example.com',
          password: invalidPassword,
        })
      ).rejects.toThrow(ValidationError);

      expect(hasher.hash).not.toHaveBeenCalled();
      expect(createdUsers).toHaveLength(0);
    }
  );

  it('rejects duplicate email case-insensitively with DuplicateEmailError without hashing or creating', async () => {
    const existingUser: UserRecord = {
      id: 'usr-existing',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: 'hashed:Password123!',
      role: 'USER',
      phoneNumber: null,
      address: null,
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    };

    const { store, createdUsers } = createFakeUserStore([existingUser]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    await expect(
      service.register({
        name: 'Sreya Rose',
        email: '  SREYA.ROSE@EXAMPLE.COM  ',
        password: 'AnotherPassword123!',
      })
    ).rejects.toThrow(DuplicateEmailError);

    expect(hasher.hash).not.toHaveBeenCalled();
    expect(createdUsers).toHaveLength(0);
  });

  it('persists trimmed phoneNumber and address when provided, and defaults omitted or blank optional fields to null', async () => {
    const { store, createdUsers } = createFakeUserStore();
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    const withOptional = await service.register({
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      password: 'Password123!',
      phoneNumber: '  +91-9876543210  ',
      address: '  MG Road, Kochi  ',
    });

    expect(withOptional.phoneNumber).toBe('+91-9876543210');
    expect(withOptional.address).toBe('MG Road, Kochi');
    expect(createdUsers[0].phoneNumber).toBe('+91-9876543210');
    expect(createdUsers[0].address).toBe('MG Road, Kochi');

    const withoutOptional = await service.register({
      name: 'Sreya Rose',
      email: 'sreya.two@example.com',
      password: 'Password123!',
      phoneNumber: '   ',
      address: null,
    });

    expect(withoutOptional.phoneNumber).toBeNull();
    expect(withoutOptional.address).toBeNull();
    expect(createdUsers[1].phoneNumber).toBeNull();
    expect(createdUsers[1].address).toBeNull();
  });

  it('authenticates a valid user with normalized email and returns UserProfile without passwordHash', async () => {
    const existingUser: UserRecord = {
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedPassword123!',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    };

    const { store } = createFakeUserStore([existingUser]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    hasher.compare.mockResolvedValue(true);

    const service = new AuthService(store, hasher, tokenGenerator);

    const result = await service.login({
      email: '  SREYA.ROSE@EXAMPLE.COM  ',
      password: 'Password123!',
    });

    expect(hasher.compare).toHaveBeenCalledTimes(1);

    expect(hasher.compare).toHaveBeenCalledWith(
      'Password123!',
      '$2b$10$hashedPassword123!'
    );

    expect(result.user).toEqual({
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    });

    expect(result.accessToken).toBe(
      'token:usr-1:USER:sreya.rose@example.com'
    );

    expect('passwordHash' in result.user).toBe(false);
  });

  it('throws UnauthorizedError when email does not exist', async () => {
    const { store } = createFakeUserStore([]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    await expect(
      service.login({
        email: 'unknown@example.com',
        password: 'Password123!',
      })
    ).rejects.toThrow(UnauthorizedError);

    expect(hasher.compare).not.toHaveBeenCalled();
    expect(tokenGenerator.generateAccessToken).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedError when password does not match', async () => {
    const existingUser: UserRecord = {
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedPassword123!',
      role: 'USER',
      phoneNumber: null,
      address: null,
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    };

    const { store } = createFakeUserStore([existingUser]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    await expect(
      service.login({
        email: 'sreya.rose@example.com',
        password: 'WrongPassword123!',
      })
    ).rejects.toThrow(UnauthorizedError);

    expect(tokenGenerator.generateAccessToken).not.toHaveBeenCalled();
  });

  it('returns user profile and accessToken on successful login without passwordHash', async () => {
    const existingUser: UserRecord = {
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedPassword123!',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    };

    const { store } = createFakeUserStore([existingUser]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    hasher.compare.mockResolvedValue(true);

    const service = new AuthService(store, hasher, tokenGenerator);

    const result = await service.login({
      email: '  SREYA.ROSE@EXAMPLE.COM  ',
      password: 'Password123!',
    });

    expect(tokenGenerator.generateAccessToken).toHaveBeenCalledTimes(1);

    expect(tokenGenerator.generateAccessToken).toHaveBeenCalledWith({
      sub: 'usr-1',
      role: 'USER',
      email: 'sreya.rose@example.com',
    });

    expect(result.accessToken).toBe(
      'token:usr-1:USER:sreya.rose@example.com'
    );

    expect(result.user).toEqual({
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      role: 'USER',
      phoneNumber: '+91-9876543210',
      address: 'Kochi, Kerala',
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    });

    expect('passwordHash' in result.user).toBe(false);
  });

  it('does not generate an access token when password is invalid', async () => {
    const existingUser: UserRecord = {
      id: 'usr-1',
      name: 'Sreya Rose',
      email: 'sreya.rose@example.com',
      passwordHash: '$2b$10$hashedPassword123!',
      role: 'USER',
      phoneNumber: null,
      address: null,
      createdAt: new Date('2026-12-10T10:00:00+05:30'),
    };

    const { store } = createFakeUserStore([existingUser]);
    const hasher = createFakeHasher();
    const tokenGenerator = createFakeTokenGenerator();

    const service = new AuthService(store, hasher, tokenGenerator);

    await expect(
      service.login({
        email: 'sreya.rose@example.com',
        password: 'WrongPassword123!',
      })
    ).rejects.toThrow(UnauthorizedError);

    expect(tokenGenerator.generateAccessToken).not.toHaveBeenCalled();
  });
});
