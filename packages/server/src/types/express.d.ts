import type { User } from '@openclaw/shared';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export {};
