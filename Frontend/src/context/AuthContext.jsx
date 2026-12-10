import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchCurrentUser,
  requestPasswordReset as apiRequestPasswordReset,
  resetPassword as apiResetPassword
} from '../services/api';

const TOKEN_KEY = 'nextjob_token';
const DEVICE_TOKEN_KEY = 'nextjob_device_token';
const TRUSTED_UNTIL_KEY = 'nextjob_trusted_until';

const AuthContext = createContext(null);

const readStorage = (key, fallback = '') => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

const writeStorage = (key, value) => {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => readStorage(TOKEN_KEY, ''));
  const [deviceToken, setDeviceToken] = useState(() => readStorage(DEVICE_TOKEN_KEY, ''));
  const [trustedUntil, setTrustedUntil] = useState(() => readStorage(TRUSTED_UNTIL_KEY, ''));
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(() => Boolean(readStorage(TOKEN_KEY, '')));

  const completeAuthSession = useCallback((authPayload) => {
    if (!authPayload) return null;
    const accessToken = authPayload.access_token || '';
    const nextDeviceToken = authPayload.device_token || readStorage(DEVICE_TOKEN_KEY, '');
    const nextTrustedUntil = authPayload.trustedUntil || authPayload.user?.trustedUntil || '';

    if (accessToken) {
      writeStorage(TOKEN_KEY, accessToken);
      setToken(accessToken);
    }
    if (nextDeviceToken) {
      writeStorage(DEVICE_TOKEN_KEY, nextDeviceToken);
      setDeviceToken(nextDeviceToken);
    }
    if (nextTrustedUntil) {
      writeStorage(TRUSTED_UNTIL_KEY, nextTrustedUntil);
      setTrustedUntil(nextTrustedUntil);
    }
    if (authPayload.user) {
      setUser(authPayload.user);
    }
    setIsLoadingAuth(false);
    return authPayload.user || null;
  }, []);

  const logout = useCallback(() => {
    // Clear JWT session while intentionally keeping nextjob_device_token intact
    // so re-login within the 7-day trusted browser window bypasses OTP automatically.
    writeStorage(TOKEN_KEY, '');
    setToken('');
    setUser(null);
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    return await apiRequestPasswordReset(email);
  }, []);

  const resetPassword = useCallback(
    async ({ email, otp, newPassword }) => {
      const res = await apiResetPassword({ email, otp, newPassword });
      completeAuthSession(res);
      return res;
    },
    [completeAuthSession]
  );

  const refreshUser = useCallback(async () => {
    const activeToken = readStorage(TOKEN_KEY, '');
    if (!activeToken) {
      setUser(null);
      setIsLoadingAuth(false);
      return null;
    }
    try {
      const data = await fetchCurrentUser();
      const loadedUser = data?.user || null;
      setUser(loadedUser);
      if (loadedUser?.trustedUntil) {
        writeStorage(TRUSTED_UNTIL_KEY, loadedUser.trustedUntil);
        setTrustedUntil(loadedUser.trustedUntil);
      }
      return loadedUser;
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        writeStorage(TOKEN_KEY, '');
        setToken('');
        setUser(null);
      }
      return null;
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      refreshUser();
    } else {
      setIsLoadingAuth(false);
    }
  }, [token, refreshUser]);

  const hasTrustedDeviceSession = Boolean(
    deviceToken && trustedUntil && new Date(trustedUntil).getTime() > Date.now()
  );

  const value = {
    user,
    setUser,
    token,
    deviceToken,
    trustedUntil,
    hasTrustedDeviceSession,
    isAuthenticated: Boolean(token && user),
    isLoadingAuth,
    completeAuthSession,
    requestPasswordReset,
    resetPassword,
    refreshUser,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

export default AuthContext;
