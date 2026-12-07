import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from "jose";

export const PROJECT_ID = "gokdiyar-9b365";
export const PROJECT_NUMBER = "423665555857";

export type KeySet = { sign: (claims: Record<string, unknown>, opts?: SignOpts) => Promise<string>; jwks: JWTVerifyGetKey };
type SignOpts = { issuer?: string; audience?: string | string[]; subject?: string; expiresIn?: string | number; issuedAt?: number; kid?: string };

/** RS256 key pair + local JWKS, like Google's endpoints but offline. */
export async function makeKeySet(kid: string): Promise<KeySet> {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const sign = async (claims: Record<string, unknown>, o: SignOpts = {}) => {
    let b = new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: o.kid ?? kid, typ: "JWT" });
    if (o.issuer) b = b.setIssuer(o.issuer);
    if (o.audience) b = b.setAudience(o.audience);
    if (o.subject) b = b.setSubject(o.subject);
    b = b.setIssuedAt(o.issuedAt).setExpirationTime(o.expiresIn ?? "1h");
    return b.sign(privateKey);
  };
  return { sign, jwks };
}

export const idTokenOpts = (sub = "uid-123") => ({
  issuer: `https://securetoken.google.com/${PROJECT_ID}`,
  audience: PROJECT_ID,
  subject: sub,
});
export const appCheckOpts = () => ({
  issuer: `https://firebaseappcheck.googleapis.com/${PROJECT_NUMBER}`,
  audience: [`projects/${PROJECT_NUMBER}`, `projects/${PROJECT_ID}`],
  subject: "1:423665555857:android:abc123",
});
