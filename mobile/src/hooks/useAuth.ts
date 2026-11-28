import { create } from 'zustand';
import { errorMessage, isApiError, loadTokens, onSessionExpired } from '../services/api';
import { AuthUser, authService } from '../services/auth.service';

type AuthState = {
  user: AuthUser | null;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
  error: string | null;
  hydrate: () => Promise<void>;
  setUser: (user: AuthUser) => void;
  signOut: () => Promise<void>;
};

let authVersion = 0;

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: 'loading',
  error: null,

  /** Read tokens from keychain at app boot, then GET /users/me. */
  async hydrate() {
    const version = ++authVersion;
    set({ status: 'loading', error: null });
    const tokens = await loadTokens();
    if (version !== authVersion) return;
    if (!tokens) {
      set({ status: 'unauthenticated', user: null });
      return;
    }
    try {
      const user = await authService.fetchMe();
      if (version === authVersion) set({ status: 'authenticated', user });
    } catch (err) {
      if (version !== authVersion) return;
      if (isApiError(err) && [401, 403].includes(err.response?.status ?? 0)) {
        await authService.signOut();
        if (version === authVersion) set({ status: 'unauthenticated', user: null });
      } else {
        set({ status: 'error', error: errorMessage(err, 'Could not restore your session. Check your connection and try again.') });
      }
    }
  },

  setUser(user) {
    authVersion += 1;
    set({ status: 'authenticated', user, error: null });
  },

  async signOut() {
    authVersion += 1;
    await authService.signOut();
    set({ status: 'unauthenticated', user: null, error: null });
  },
}));

// Keep navigation in sync when a protected request loses its refresh session.
onSessionExpired(() => {
  authVersion += 1;
  useAuth.setState({ status: 'unauthenticated', user: null, error: null });
});
