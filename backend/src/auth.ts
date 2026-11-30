import { Router, type Request, type Response, type NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import { db } from './db';
import { HttpError, type Account } from './http';
import { loginSchema, registerSchema } from '../../shared/schemas';
import { createRateLimiter } from './security';
const dummyHash = bcrypt.hash(randomUUID(), 12);
const selectUser = {
  user_id: true,
  role_id: true,
  username: true,
  email: true,
  full_name: true,
} as const;
export async function audit(
  req: Request,
  action: string,
  userId: number | null,
  result = 'SUCCESS',
) {
  await db.audit_logs.create({
    data: {
      user_id: userId,
      action,
      entity_type: 'USER',
      entity_id: userId,
      ip_address: req.ip,
      user_agent: String(req.headers['user-agent'] || '').slice(0, 500),
      result,
    },
  });
}
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!match || match[1].length > 4096) throw new HttpError(401, 'Please sign in to continue.');
  let claims: jwt.JwtPayload;
  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET!, {
      algorithms: ['HS256'],
      maxAge: '2h',
      clockTolerance: 5,
    });
    if (
      typeof payload === 'string' ||
      !Number.isSafeInteger(payload.user_id) ||
      payload.user_id <= 0 ||
      payload.user_id > 2147483647 ||
      typeof payload.exp !== 'number' ||
      !Number.isInteger(payload.exp) ||
      typeof payload.iat !== 'number' ||
      !Number.isInteger(payload.iat) ||
      payload.iat > Math.floor(Date.now() / 1000) + 5 ||
      payload.exp <= payload.iat ||
      payload.exp - payload.iat > 7200
    )
      throw Error();
    claims = payload;
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again.');
  }
  const hash = createHash('sha256').update(match[1]).digest('hex');
  const revoked = await db.revoked_tokens.findUnique({ where: { token_hash: hash } });
  if (revoked && revoked.expires_at > new Date())
    throw new HttpError(401, 'Your session has expired. Please sign in again.');
  const user = await db.users.findUnique({
    where: { user_id: claims.user_id },
    select: selectUser,
  });
  if (!user) throw new HttpError(401, 'Please sign in to continue.');
  req.user = user;
  req.tokenHash = hash;
  req.tokenExpiry = claims.exp!;
  next();
}
const loginIpLimiter = createRateLimiter({
  max: 60,
  windowMs: 900000,
  message: 'Too many sign-in attempts. Please try again later.',
});
const loginAccountLimiter = createRateLimiter({
  max: 20,
  windowMs: 900000,
  key: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return createHash('sha256')
      .update(req.ip + '|' + email)
      .digest('hex');
  },
  message: 'Too many sign-in attempts. Please try again later.',
});
const registrationLimiter = createRateLimiter({
  max: 10,
  windowMs: 3600000,
  message: 'Too many registration attempts. Please try again later.',
});
export const authRouter = Router();
authRouter.post('/register', registrationLimiter, async (req, res) => {
  const body = registerSchema.parse(req.body);
  const password_hash = await bcrypt.hash(body.password, 12);
  const user = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${body.email}))`;
    if (
      await tx.users.findFirst({
        where: {
          OR: [{ email: { equals: body.email, mode: 'insensitive' } }, { username: body.username }],
        },
      })
    )
      throw new HttpError(409, 'Email or username is already registered.');
    const role = await tx.roles.findFirst({
      where: { role_name: { equals: 'user', mode: 'insensitive' } },
    });
    if (!role) throw new HttpError(503, 'Default user role is not configured.');
    const created = await tx.users.create({
      data: {
        role_id: role.role_id,
        username: body.username,
        email: body.email,
        full_name: body.full_name,
        password_hash,
      },
      select: selectUser,
    });
    await tx.audit_logs.create({
      data: {
        user_id: created.user_id,
        action: 'REGISTER',
        entity_type: 'USER',
        entity_id: created.user_id,
        result: 'SUCCESS',
        ip_address: req.ip,
      },
    });
    return created;
  });
  res.status(201).json({ success: true, data: user, message: 'Registration successful' });
});
authRouter.post('/login', loginIpLimiter, loginAccountLimiter, async (req, res) => {
  const body = loginSchema.parse(req.body);
  const user = await db.users.findFirst({
    where: { email: { equals: body.email, mode: 'insensitive' } },
  });
  const passwordValid = await bcrypt.compare(
    body.password,
    user?.password_hash || (await dummyHash),
  );
  if (!user || !passwordValid) {
    await audit(req, 'LOGIN', user?.user_id || null, 'FAILED');
    throw new HttpError(401, 'Invalid email or password.');
  }
  const token = jwt.sign({ user_id: user.user_id }, process.env.JWT_SECRET!, {
    expiresIn: '2h',
    algorithm: 'HS256',
    jwtid: randomUUID(),
  });
  await audit(req, 'LOGIN', user.user_id);
  const account: Account = {
    user_id: user.user_id,
    role_id: user.role_id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
  };
  res.json({ success: true, token, user: account });
});
authRouter.get('/me', authenticate, (req, res) => res.json({ success: true, user: req.user }));
authRouter.post('/logout', authenticate, async (req, res) => {
  await db.revoked_tokens.upsert({
    where: { token_hash: req.tokenHash },
    create: { token_hash: req.tokenHash, expires_at: new Date(req.tokenExpiry * 1000) },
    update: {},
  });
  await audit(req, 'LOGOUT', req.user.user_id);
  res.json({ success: true });
});
