import { AuthService } from '../../src/domain/authService.js';
import type { PasswordHasher, UserRecord, UserStore } from '../../src/domain/types.js';

function createFakeUserStore() {
  const createdUsers: Array<Omit<UserRecord, 'id' | 'createdAt'>> = [];
  let seq = 1;

  const store: UserStore = {
    async create(data) {
      createdUsers.push(data);
      return {
        ...data,
        id: `usr-${seq++}`,
        createdAt: new Date('2026-12-12T20:28:00+05:30'),
      };
    },
  };

  return { store, createdUsers };
}

function createFakeHasher(): PasswordHasher & {
  hash: jest.Mock<Promise<string>, [string]>;
} {
  return {
    hash: jest.fn(async (plainText: string) => `hashed:${plainText}`),
  };
}

describe('AuthService - Basic Registration', () => {
  it('registers a user with trimmed name, lowercase email, hashed password, USER role, and omits passwordHash', async () => {
    const { store, createdUsers } = createFakeUserStore();
    const hasher = createFakeHasher();
    const service = new AuthService(store, hasher);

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
    });

    expect(profile.id).toBe('usr-1');
    expect(profile.name).toBe('Sreya Rose');
    expect(profile.email).toBe('sreya.rose@example.com');
    expect(profile.role).toBe('USER');
    expect('passwordHash' in profile).toBe(false);
  });
});