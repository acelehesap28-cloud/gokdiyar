// Firebase ID token and App Check token verification (RS256, Google JWKS).
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export class AuthError extends Error {
  constructor(message = "unauthorized") {
    super(message);
    this.name = "AuthError";
  }
}

const CLOCK_TOLERANCE_S = 30;

// Production key sets: module-level so the JWKS is fetched once per isolate and
// re-fetched by jose when Google rotates keys (cooldown/caching built in).
export const firebaseIdJwks: JWTVerifyGetKey = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);
export const appCheckJwks: JWTVerifyGetKey = createRemoteJWKSet(new URL("https://firebaseappcheck.googleapis.com/v1/jwks"));

/** Verifies a Firebase Auth ID token. `now` is epoch milliseconds (defaults to Date.now()). */
export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
  jwks: JWTVerifyGetKey,
  now: number = Date.now(),
): Promise<{ uid: string; authTime: number }> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
      currentDate: new Date(now),
      clockTolerance: CLOCK_TOLERANCE_S,
      requiredClaims: ["sub", "iat", "exp", "auth_time"],
    });
    const uid = payload.sub;
    const authTime = payload["auth_time"];
    if (typeof uid !== "string" || uid.length < 1 || uid.length > 128) throw new AuthError("bad sub");
    if (typeof authTime !== "number" || authTime > Math.floor(now / 1000) + CLOCK_TOLERANCE_S) throw new AuthError("bad auth_time");
    return { uid, authTime };
  } catch (e) {
    if (e instanceof AuthError) throw e;
    throw new AuthError();
  }
}

/** Verifies a Firebase App Check token (Play Integrity provider on Android). */
export async function verifyAppCheck(token: string, projectNumber: string, jwks: JWTVerifyGetKey): Promise<{ appId: string }> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://firebaseappcheck.googleapis.com/${projectNumber}`,
      audience: `projects/${projectNumber}`,
      algorithms: ["RS256"],
      clockTolerance: CLOCK_TOLERANCE_S,
      requiredClaims: ["sub", "exp"],
    });
    const appId = payload.sub;
    if (typeof appId !== "string" || appId.length < 1 || appId.length > 256) throw new AuthError("bad sub");
    return { appId };
  } catch (e) {
    if (e instanceof AuthError) throw e;
    throw new AuthError();
  }
}
