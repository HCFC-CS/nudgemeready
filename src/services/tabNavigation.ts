export const TAB_SCREEN_NAMES = ["Home", "Today", "Capture", "More", "Focus"] as const;

export type TabScreenName = (typeof TAB_SCREEN_NAMES)[number];

type NavRoute = {
  name: string;
  state?: NavState;
};

type NavState = {
  index?: number;
  routes: NavRoute[];
};

function isTabScreen(name: string): name is TabScreenName {
  return (TAB_SCREEN_NAMES as readonly string[]).includes(name);
}

/** The tab bar can sit inside the tab navigator or a parent stack that contains Tabs. */
export function resolveActiveTab(state: NavState | undefined): TabScreenName | null {
  if (!state?.routes.length) {
    return null;
  }
  const current = state.routes[state.index ?? 0];
  const isTabNavigator =
    state.routes.some((route) => route.name === "Home") && state.routes.some((route) => route.name === "Capture");
  if (isTabNavigator && current && isTabScreen(current.name)) {
    return current.name;
  }
  const tabs = state.routes.find((route) => route.name === "Tabs");
  if (tabs?.state) {
    return resolveActiveTab(tabs.state);
  }
  if (current?.name === "Tabs") {
    return "Home";
  }
  return null;
}
