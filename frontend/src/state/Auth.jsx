import React, {createContext, useContext, useEffect, useState} from 'react';
import {api, resetCsrf} from '../lib/api.js';

//Authentication state management
const AuthCntxt = createContext(null);

export function AuthProvider({children}) {
  //user state
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  //refresh current user info
  async function refresh() {
    setLoading(true);
    try {
      const data = await api.getMe();
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {refresh();}, []);

  //login function
  async function login(email, password) {
    const data = await api.login(email, password);
    setUser(data.user);
  }

  //register function
  async function register(email, password) {
    const data = await api.register(email, password);
    setUser(data.user);
  }

  //logout function
  async function logout() {
    try {
      await api.logout();
    } finally {
      //reset CSRF cache so next login/register fetches a fresh token
      resetCsrf();
      setUser(null);
    }
  }

  //context value
  const value = {
    user,
    loading,
    login,
    register,
    logout,
    refresh,
  };

  //provide context to children
  return <AuthCntxt.Provider value={value}>{children}</AuthCntxt.Provider>;
}

//hook to use auth context
export function useAuth() {
  return useContext(AuthCntxt);
}
