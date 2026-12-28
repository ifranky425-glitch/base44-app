import React, { createContext, useState, useContext, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

const AuthContext = createContext();

const clearStoredToken = () => {
  window.localStorage.removeItem('base44_access_token');
  window.localStorage.removeItem('token');
};

const hasStoredToken = () =>
  Boolean(
    window.localStorage.getItem('base44_access_token') ||
      window.localStorage.getItem('token'),
  );

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    checkAppState();
  }, []);

  const checkAppState = async () => {
    // The preview backend only authenticates with a bearer token, so with no
    // token stored the /User/me request can only 401 — which the SDK logs as a
    // console error on every anonymous page load. Treat it as signed out.
    if (import.meta.env.DEV && !hasStoredToken()) {
      setUser(null);
      setIsAuthenticated(false);
      setAuthError(null);
      setIsLoadingAuth(false);
      return;
    }
    try {
      setIsLoadingAuth(true);
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        // An expired or rejected token would otherwise be replayed on every
        // load, logging the same 401 again.
        if (import.meta.env.DEV && error.status === 401) clearStoredToken();
        setUser(null);
        setIsAuthenticated(false);
        setAuthError(null);
      } else if (error.status === 400 && error.data?.extra_data?.reason === 'user_not_registered') {
        setUser(null);
        setIsAuthenticated(false);
        setAuthError({ type: 'user_not_registered', message: 'User not registered for this app' });
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setAuthError({ type: 'unknown', message: error.message || 'An unexpected error occurred' });
      }
    } finally {
      setIsLoadingAuth(false);
    }
  };

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    if (import.meta.env.DEV) {
      // The SDK sends sign-out to the hosted Base44 endpoint, which does not
      // serve this app. Clear the local session and stay in the app instead.
      clearStoredToken();
      if (shouldRedirect) window.location.href = '/login';
      return;
    }
    if (shouldRedirect) {
      base44.auth.logout();
    } else {
      base44.auth.logout(window.location.href);
    }
  };

  const navigateToLogin = () => {
    base44.auth.redirectToLogin();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        authError,
        logout,
        navigateToLogin,
        checkAppState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};