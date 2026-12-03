import AppShell from "./components/AppShell";
import MarketingLanding from "./pages/MarketingLanding";

export default function App() {
  const isAppRoute = window.location.pathname === "/app" || window.location.pathname.startsWith("/app/");
  return isAppRoute ? <AppShell /> : <MarketingLanding />;
}
