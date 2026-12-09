import { createContext, useContext } from "react";

export const Auth = createContext(null);
export function useAuth() { return useContext(Auth); }
