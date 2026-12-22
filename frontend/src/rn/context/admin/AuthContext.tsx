// @ts-nocheck
/**
 * Admin AuthContext — frontend/ version.
 * The old one logged in itself and kept the token in AsyncStorage. In frontend/
 * the app's one login session (src/store.jsx, src/api/client.js) is the source:
 * the user comes from the server (GET /auth/me), the token stays in memory, and
 * logout ends the shared session. The shape the screens read is unchanged:
 * { user, isAuthenticated, isReady, isLoggingIn, error, login, logout }.
 */
import React, { createContext, useContext, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useApp } from '../../../store';

// keys the old admin portal stored; cleared on logout
const OLD_KEYS = ['auth_token', 'auth_user'];

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const { user: shared, logout: sharedLogout } = useApp();

  const user = useMemo(() => (shared ? {
    id: shared.userId,
    username: shared.username,
    fullName: shared.name || shared.username,
    email: shared.email ?? null,
    role: (shared.roles || []).some((r) => r.role === 'super_admin') ? 'super_admin' : 'admin',
    isActive: true,
  } : null), [shared]);

  const value = useMemo(() => ({
    user,
    isAuthenticated: !!user,
    isReady: true,
    isLoggingIn: false,
    error: null,
    login: async () => false, // the shared login page signs in
    logout: async () => {
      await AsyncStorage.multiRemove(OLD_KEYS);
      await sharedLogout();
    },
  }), [user, sharedLogout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};

export default AuthContext;
