import { EntityManager, IsNull, MoreThan } from "typeorm";
import { insertRow } from "@/providers/database/queries";
import { RefreshTokenEntity, UserEntity } from "@/providers/database/entities";
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { env } from "@/config";
import { randomSecret, sha256 } from "@/common/utils/crypto";
import { DatabaseService } from "@/providers/database/database.service";
import { LoginDto, RegisterDto } from "./dto/auth.dto";

// Lower cost in tests so the suite stays fast; 12 rounds everywhere else.
export const BCRYPT_ROUNDS = env.NODE_ENV === "test" ? 4 : 12;

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.database.manager
      .getRepository(UserEntity)
      .findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException("Email is already registered");

    const user = await insertRow(
      this.database.manager.getRepository(UserEntity),
      {
        name: dto.name.trim(),
        email: dto.email,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      },
    );
    return this.buildSession(user);
  }

  async login(dto: LoginDto) {
    return this.buildSession(
      await this.verifyCredentials(dto.email, dto.password),
    );
  }

  /** Checks email + password. Also used by the widget sign-in. */
  async verifyCredentials(email: string, password: string) {
    const user = await this.database.manager
      .getRepository(UserEntity)
      .findOne({ where: { email } });
    // Same message for unknown email and wrong password (no user enumeration).
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!user || !ok) {
      throw new UnauthorizedException("Invalid email or password");
    }
    return user;
  }

  /** Refresh tokens are single use: the old one is revoked and a new pair issued. */
  async refresh(refreshToken: string) {
    return this.database.source.transaction(async (manager) => {
      const tokens = manager.getRepository(RefreshTokenEntity);
      const now = new Date();
      const active = {
        tokenHash: sha256(refreshToken),
        revokedAt: IsNull(),
        expiresAt: MoreThan(now),
      };
      const consumed = await tokens.update(active, { revokedAt: now });
      if (!consumed.affected)
        throw new UnauthorizedException("Invalid or expired refresh token");
      const stored = await tokens.findOneOrFail({
        where: { tokenHash: active.tokenHash },
        relations: { user: true },
      });
      return this.buildSession(stored.user!, manager);
    });
  }

  async logout(refreshToken: string) {
    await this.database.manager
      .getRepository(RefreshTokenEntity)
      .update(
        { tokenHash: sha256(refreshToken), revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    return { message: "Logged out" };
  }

  /** Issues an access JWT plus a stored (hashed) refresh token. */
  async buildSession(
    user: { id: string; email: string; name: string },
    manager: EntityManager = this.database.manager,
  ) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email },
      { secret: env.JWT_ACCESS_SECRET, expiresIn: env.JWT_ACCESS_TTL as any },
    );
    const refreshToken = randomSecret(48);
    const expiresAt = new Date(Date.now() + env.REFRESH_TTL_DAYS * 86_400_000);
    await insertRow(manager.getRepository(RefreshTokenEntity), {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt,
    });
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(
        this.jwt.decode<{ exp: number }>(accessToken).exp * 1000,
      ).toISOString(),
      refreshTokenExpiresAt: expiresAt.toISOString(),
      user: { id: user.id, name: user.name, email: user.email },
    };
  }
}
