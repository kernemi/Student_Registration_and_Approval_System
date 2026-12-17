// @uniflow/auth-middleware — shared JWT + role middleware.
export {
  signToken,
  verifyToken,
  TokenError,
  type AuthenticatedUser,
  type Role,
  type SignTokenOptions,
  type TokenClaims,
  type TokenFailure,
} from './tokens.js';
export {
  requireAuth,
  requireRole,
  type RequireAuthOptions,
} from './middleware.js';

