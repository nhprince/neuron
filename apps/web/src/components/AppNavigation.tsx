import { Brand, Icon, navItems, type Page } from "./ui";

export function AppSidebar({ activePage }: { activePage: Page }) {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="sidebar-group-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <a
            key={item.page}
            className={`nav-link ${activePage === item.page ? "is-active" : ""}`}
            href={item.page === "overview" ? "/app" : `/app/${item.page}`}
            aria-current={activePage === item.page ? "page" : undefined}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            {activePage === item.page ? <span className="nav-active-mark" /> : null}
          </a>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-trust">
          <span className="trust-icon">
            <Icon name="shield" size={17} />
          </span>
          <div>
            <strong>Your memory, your call.</strong>
            <p>Built around your ownership.</p>
          </div>
        </div>
        <div className="sidebar-meta">
          <span>NEURON</span>
          <span className="meta-separator">·</span>
          <span>EARLY ACCESS</span>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav({ activePage }: { activePage: Page }) {
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {navItems.map((item) => (
        <a
          key={item.page}
          className={`mobile-nav-link ${activePage === item.page ? "is-active" : ""}`}
          href={item.page === "overview" ? "/app" : `/app/${item.page}`}
          aria-current={activePage === item.page ? "page" : undefined}
        >
          <Icon name={item.icon} size={19} />
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
