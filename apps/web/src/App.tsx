import "./auth.css";
import "./dashboard.css";
import AppShell from "./components/AppShell";
import { ConsentPage, SignInPage } from "./pages/AuthPages";
import MarketingLanding from "./pages/MarketingLanding";
import SetupPage from "./pages/SetupPage";
import WelcomePage from "./pages/WelcomePage";

type Route = "welcome" | "setup" | "sign-in" | "consent" | "app" | "marketing";

function routeForPath(pathname: string): Route {
  if (pathname === "/welcome") return "welcome";
  if (pathname === "/setup") return "setup";
  if (pathname === "/sign-in") return "sign-in";
  if (pathname === "/consent") return "consent";
  if (pathname === "/app" || pathname.startsWith("/app/")) return "app";
  return "marketing";
}

export default function App() {
  const route = routeForPath(window.location.pathname);

  if (route === "welcome") return <WelcomePage />;
  if (route === "setup") return <SetupPage />;
  if (route === "sign-in") return <SignInPage />;
  if (route === "consent") return <ConsentPage />;
  if (route === "app") return <AppShell />;
  return <MarketingLanding />;
}
