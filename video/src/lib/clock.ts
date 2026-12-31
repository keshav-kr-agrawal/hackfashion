import { createContext, useContext } from "react";
/** Storyboard frame, set once in Video.tsx. Scenes ask for it relative to where they start. */
export const Clock = createContext({ frame: 0, start: 0 });
export const useCurrentFrame = () => { const c = useContext(Clock); return c.frame - c.start; };
