import { JwtTokenGenerator } from '../../src/infrastructure/security/jwtTokenGenerator.js';
import type { AccessTokenPayload } from '../../src/domain/types.js';

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  const base64Url = parts[1] ?? '';
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>;
}

describe('JwtTokenGenerator - Token Generation (TDD RED)', () => {
  it('generates a signed JWT containing sub, role, email, and exp claims', async () => {
    const generator = new JwtTokenGenerator({
      secret: 'test-jwt-secret-key-for-unit-testing',
      expiresIn: '1h',
    });

    const payload: AccessTokenPayload = {
      sub: 'usr-123',
      role: 'USER',
      email: 'sreya.rose@example.com',
    };

    const token = await generator.generateAccessToken(payload);

    expect(typeof token).toBe('string');
    const segments = token.split('.');
    expect(segments).toHaveLength(3);
    expect(segments.every((part) => part.length > 0)).toBe(true);

    const decoded = decodeJwtPayload(token);
    expect(decoded.sub).toBe('usr-123');
    expect(decoded.role).toBe('USER');
    expect(decoded.email).toBe('sreya.rose@example.com');
    expect(typeof decoded.exp).toBe('number');
  });
});