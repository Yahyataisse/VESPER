import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  user?: { id: string; role: 'owner' | 'editor' | 'viewer' };
}

const secret: string = process.env.JWT_SECRET ?? '';
if (!secret || secret.length < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required.' });
  try {
    const claims = jwt.verify(header.slice(7), secret) as jwt.JwtPayload;
    if (typeof claims.sub !== 'string' || !['owner', 'editor', 'viewer'].includes(String(claims.role))) {
      return res.status(401).json({ error: 'Invalid access token.' });
    }
    req.user = { id: claims.sub, role: claims.role as AuthRequest['user'] extends infer U ? U extends { role: infer R } ? R : never : never };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token.' });
  }
}

export function issueToken(user: { id: string; role: string }) {
  return jwt.sign({ role: user.role }, secret, { subject: user.id, expiresIn: '12h', issuer: 'vesper' });
}
