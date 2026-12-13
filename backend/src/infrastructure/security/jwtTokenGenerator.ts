
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { AccessTokenPayload, TokenGenerator } from '../../domain/types.js';

export interface JwtTokenGeneratorOptions {
  secret: string;
  expiresIn?: SignOptions['expiresIn'];
}

export class JwtTokenGenerator implements TokenGenerator {
  private readonly secret: string;
  private readonly expiresIn: SignOptions['expiresIn'];

  constructor(options: JwtTokenGeneratorOptions) {
    const trimmedSecret = options.secret.trim();

    if (!trimmedSecret) {
      throw new Error('JWT secret must not be empty');
    }

    this.secret = trimmedSecret;
    this.expiresIn = options.expiresIn ?? '1h';
  }

  generateAccessToken(payload: AccessTokenPayload): string {
    const signOptions: SignOptions = {
      subject: payload.sub,
      expiresIn: this.expiresIn ?? '1h',
    };

    return jwt.sign(
      {
        role: payload.role,
        email: payload.email,
      },
      this.secret,
      signOptions
    );
  }
}
