import { createContext } from "react";

/** Runs a menu item's command once its menu has closed, when focus is free to move to a field. */
export const MenuRunContext = createContext((run: () => void) => run());
