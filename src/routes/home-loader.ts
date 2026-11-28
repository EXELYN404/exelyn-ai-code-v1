import { redirect } from "react-router";
import { readPinnedHomeRoute } from "#/hooks/use-pinned-home-route";

/**
 * The workspace entry point honours the sidebar pin: entering the home sends
 * the user to the page they starred. `readPinnedHomeRoute` only resolves routes
 * that exist, so a stale pin falls through to the home screen.
 */
export const clientLoader = () => {
  const pinnedRoute = readPinnedHomeRoute();
  if (pinnedRoute && pinnedRoute !== "/conversations") {
    return redirect(pinnedRoute);
  }
  return null;
};
