import { useEffect, useState } from "react";
import { AppSidebar, MobileNav } from "./AppNavigation";
import { Icon, navItems, StatusDot, type ApiState, type Page } from "./ui";
import { ConnectionsPage, OverviewPage, PrivacyPage } from "../pages/WorkspacePages";
import MemoryLibraryPage from "../pages/MemoryLibraryPage";

function pageFromPath(path: string): Page {
  if (path.startsWith("/app/memory")) return "memory";
  if (path.startsWith("/app/connections")) return "connections";
  if (path.startsWith("/app/privacy")) return "privacy";
  return "overview";
}

export default function AppShell() {
  const activePage = pageFromPath(window.location.pathname);
  const [apiState, setApiState] = useState<ApiState>("checking");
  const currentLabel = navItems.find((item) => item.page === activePage)?.label ?? "Overview";

  useEffect(() => {
    let active = true;
    fetch("/health")
      .then((response) => {
        if (!response.ok) throw new Error("API health check failed");
        return response.json();
      })
      .then(() => { if (active) setApiState("online"); })
      .catch(() => { if (active) setApiState("offline"); });
    return () => { active = false; };
  }, []);

  return (
    <div className="app-shell">
      <AppSidebar activePage={activePage} />
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><Icon name="chevron-right" size={13} /><strong>{currentLabel}</strong></div>
          <div className="topbar-actions">
            <div className={`api-status api-status--${apiState}`}><StatusDot tone={apiState === "online" ? "success" : apiState === "offline" ? "warning" : "muted"} /><span>{apiState === "online" ? "API reachable" : apiState === "offline" ? "API unavailable" : "Checking API"}</span></div>
            <button className="account-button" type="button" aria-label="Local preview account" title="Local preview account">P</button>
          </div>
        </header>
        <main className="page-content">
          {activePage === "overview" ? <OverviewPage apiState={apiState} /> : null}
          {activePage === "memory" ? <MemoryLibraryPage /> : null}
          {activePage === "connections" ? <ConnectionsPage /> : null}
          {activePage === "privacy" ? <PrivacyPage /> : null}
          <footer className="app-footer">
            <span>NEURON · Early development preview</span>
            <a href="https://github.com/nhprince/neuron" target="_blank" rel="noreferrer">View repository <Icon name="external" size={13} /></a>
          </footer>
        </main>
      </div>
      <MobileNav activePage={activePage} />
    </div>
  );
}
