
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../../src/domain/errors.js';
import { JwtTokenGenerator } from '../../src/infrastructure/security/jwtTokenGenerator.js';
import { JwtTokenVerifier } from '../../src/infrastructure/security/jwtTokenVerifier.js';

const SECRET = 'test-jwt-secret-key-for-unit-testing';

describe('JwtTokenVerifier', () => {
  const generator = new JwtTokenGenerator({
    secret: SECRET,
    expiresIn: '1h',
  });

  const verifier = new JwtTokenVerifier({
    secret: SECRET,
  });

  it('verifies a valid token and returns sub, role, and email', () => {
    const token = generator.generateAccessToken({
      sub: 'usr-123',
      role: 'USER',
      email: 'sreya.rose@example.com',
    });

    const payload = verifier.verifyAccessToken(token);

    expect(payload).toEqual({
      sub: 'usr-123',
      role: 'USER',
      email: 'sreya.rose@example.com',
    });
  });

  it('rejects a token signed with a different secret', () => {
    const token = generator.generateAccessToken({
      sub: 'usr-123',
      role: 'USER',
      email: 'sreya.rose@example.com',
    });

    const wrongSecretVerifier = new JwtTokenVerifier({
      secret: 'different-secret-key-value',
    });

    expect(() => wrongSecretVerifier.verifyAccessToken(token))
      .toThrow(UnauthorizedError);
  });

  it('rejects an expired token', () => {
    const expiredToken = jwt.sign(
      {
        role: 'USER',
        email: 'sreya.rose@example.com',
      },
      SECRET,
      {
        subject: 'usr-123',
        expiresIn: -10,
      }
    );

    expect(() => verifier.verifyAccessToken(expiredToken))
      .toThrow(UnauthorizedError);
  });

  it.each(['', 'not-a-jwt', 'header.payload', 'a.b.c'])(
    'rejects malformed token %j',
    (malformedToken) => {
      expect(() => verifier.verifyAccessToken(malformedToken))
        .toThrow(UnauthorizedError);
    }
  );
});
