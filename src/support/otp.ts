import pg from 'pg';
import { env } from './env';

/**
 * Reads the latest unused sign-up / password-reset OTP for a user straight from the Identity database.
 * The E2E stack has no e-mail provider, but the backend persists every OTP before trying to send it.
 */
export async function readLatestOtp(email: string, { timeoutMs = 10_000 } = {}): Promise<string> {
  const client = new pg.Client({ connectionString: env.identityDbUrl });
  await client.connect();
  try {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const { rows } = await client.query<{ OtpCode: string }>(
        `SELECT o."OtpCode"
           FROM identity.user_otps o
           JOIN identity."user" u ON u."Id" = o."UserId"
          WHERE u."NormalizedEmail" = upper($1)
            AND o."IsUsed" = false
            AND o."ExpiresAt" > now() at time zone 'utc'
          ORDER BY o."CreatedAt" DESC
          LIMIT 1`,
        [email],
      );
      if (rows[0]?.OtpCode) return rows[0].OtpCode;
      if (Date.now() > deadline) throw new Error(`No OTP found for ${email} within ${timeoutMs}ms`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  } finally {
    await client.end();
  }
}
