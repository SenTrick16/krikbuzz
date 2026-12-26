import { describe, expect, it, vi } from 'vitest';
import { signAuthToken } from '../../src/services/authService.js';
import { requireAuth, requireRole } from '../../src/middleware/auth.js';

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null));
  });
}

describe('auth middleware & RBAC', () => {
  it('rejects requests without a bearer token with 401', async () => {
    const req = { headers: {} };
    const err = await runMiddleware(requireAuth, req);
    expect(err).toBeTruthy();
    expect(err.status).toBe(401);
  });

  it('attaches decoded user and blocks non-admin from admin routes with 403', async () => {
    const fanToken = signAuthToken({
      id: 'user-1',
      email: 'fan@example.com',
      name: 'Fan User',
      role: 'fan',
    });
    const req = { headers: { authorization: `Bearer ${fanToken}` } };

    const authErr = await runMiddleware(requireAuth, req);
    expect(authErr).toBeNull();
    expect(req.user.role).toBe('fan');

    const roleErr = await runMiddleware(requireRole('admin'), req);
    expect(roleErr).toBeTruthy();
    expect(roleErr.status).toBe(403);
  });

  it('allows admin tokens through requireRole("admin")', async () => {
    const adminToken = signAuthToken({
      id: 'admin-1',
      email: 'admin@krikbuzz.live',
      name: 'Admin',
      role: 'admin',
    });
    const req = { headers: { authorization: `Bearer ${adminToken}` } };

    const authErr = await runMiddleware(requireAuth, req);
    expect(authErr).toBeNull();

    const roleErr = await runMiddleware(requireRole('admin'), req);
    expect(roleErr).toBeNull();
  });
});
