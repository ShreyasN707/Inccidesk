import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setToken, setAuthFailHandler } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const qc = useQueryClient();

  const setSession = (session) => {
    setToken(session ? session.token : null);
    setUser(session ? session.user : null);
    if (!session) qc.clear();
  };
  useEffect(() => { setAuthFailHandler(() => setSession(null)); });

  const enter = (path) => async (body) => setSession((await api.post(path, body)).data);
  const value = { user, login: enter('/auth/login'), register: enter('/auth/register'), logout: () => setSession(null) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
