import AppShell from "./components/AppShell";
import MarketingLanding from "./pages/MarketingLanding";
import SetupPage from "./pages/SetupPage";
import WelcomePage from "./pages/WelcomePage";

type Route = "welcome" | "setup" | "app" | "marketing";

function routeForPath(pathname: string): Route {
  if (pathname === "/welcome") return "welcome";
  if (pathname === "/setup") return "setup";
  if (pathname === "/app" || pathname.startsWith("/app/")) return "app";
  return "marketing";
}

export default function App() {
  const route = routeForPath(window.location.pathname);

  if (route === "welcome") return <WelcomePage />;
  if (route === "setup") return <SetupPage />;
  if (route === "app") return <AppShell />;
  return <MarketingLanding />;
}
