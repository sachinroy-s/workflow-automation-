import { create } from 'zustand';
import api from '../services/api';

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitialized: false,
  isLoading: false,

  setAuth: ({ user, accessToken }) =>
    set({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isInitialized: true,
    }),

  clearAuth: () =>
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isInitialized: true,
    }),

  initAuth: async () => {
    if (get().isInitialized) return;
    try {
      const res = await api.post('/auth/refresh');
      set({
        user: res.data.user,
        accessToken: res.data.accessToken,
        isAuthenticated: true,
        isInitialized: true,
      });
    } catch {
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isInitialized: true,
      });
    }
  },

  login: async (credentials) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/login', credentials);
      set({
        user: res.data.user,
        accessToken: res.data.accessToken,
        isAuthenticated: true,
        isInitialized: true,
      });
      return res.data;
    } finally {
      set({ isLoading: false });
    }
  },

  register: async (payload) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/register', payload);
      set({
        user: res.data.user,
        accessToken: res.data.accessToken,
        isAuthenticated: true,
        isInitialized: true,
      });
      return res.data;
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout errors
    } finally {
      get().clearAuth();
    }
  },

  fetchMe: async () => {
    const res = await api.get('/auth/me');
    set({ user: res.data.user });
    return res.data.user;
  },

  updateProfile: async (payload) => {
    const res = await api.patch('/auth/me', payload);
    set({ user: res.data.user });
    return res.data.user;
  },
}));
