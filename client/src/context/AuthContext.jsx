import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { hasChefAccess, hasCustomerAccess } from '../utils/auth';

// Create the authentication context
const AuthContext = createContext(null);

// Custom hook to access authentication details
export function useAuth() {
  return useContext(AuthContext);
}

// Authentication provider
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check whether a user is already logged in
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('mealmitra_token');

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        setUser(response.data.user);
      } catch {
        localStorage.removeItem('mealmitra_token');
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  // Register a new customer
  const register = async (userData) => {
    const response = await api.post('/auth/register', userData);
    return response.data;
  };

  // Log in an existing user
  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials);

    const { token, user } = response.data;

    localStorage.setItem('mealmitra_token', token);
    setUser(user);

    return response.data;
  };

  const refreshUser = useCallback(async () => {
    const response = await api.get('/auth/me');
    setUser(response.data.user);
    return response.data.user;
  }, []);

  // Log out the current user
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('mealmitra_token');
      setUser(null);
    }
  };

  // Shared authentication values
  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    isChef: hasChefAccess(user),
    isCustomer: hasCustomerAccess(user),
    register,
    login,
    logout,
    refreshUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
