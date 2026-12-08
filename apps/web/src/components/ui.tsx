import type { ReactNode } from "react";

export type ApiState = "checking" | "online" | "offline";
export type Page = "overview" | "memory" | "connections" | "privacy" | "project";
export type IconName =
  | "overview"
  | "memory"
  | "connections"
  | "privacy"
  | "arrow-up-right"
  | "arrow-right"
  | "arrow-left"
  | "chevron-right"
  | "shield"
  | "sparkles"
  | "search"
  | "plus"
  | "more"
  | "clock"
  | "folder"
  | "layers"
  | "lock"
  | "download"
  | "external"
  | "menu"
  | "check"
  | "info"
  | "activity"
  | "settings"
  | "command"
  | "edit"
  | "archive"
  | "restore"
  | "trash"
  | "x"
  | "tag"
  | "filter"
  | "alert"
  | "key"
  | "plug"
  | "eye"
  | "pause"
  | "user";

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const
  };

  const paths: Record<IconName, ReactNode> = {
    overview: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    memory: (
      <>
        <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
        <path d="m4.5 8.2 7.5 4.3 7.5-4.3M12 12.5v8" />
      </>
    ),
    connections: (
      <>
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="6" r="2.5" />
        <circle cx="18" cy="18" r="2.5" />
        <path d="m8.2 10.8 7.5-3.6M8.2 13.2l7.5 3.6" />
      </>
    ),
    privacy: (
      <>
        <rect x="5" y="10" width="14" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2.5" />
      </>
    ),
    "arrow-up-right": (
      <>
        <path d="M7 17 17 7M7 7h10v10" />
      </>
    ),
    "arrow-right": (
      <>
        <path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5" />
      </>
    ),
    "arrow-left": (
      <>
        <path d="M19.5 12h-14M10.5 6.5 5 12l5.5 5.5" />
      </>
    ),
    "chevron-right": <path d="m9 18 6-6-6-6" />,
    shield: (
      <>
        <path d="M12 3 19 6v5.5c0 4.2-2.7 7.7-7 9.5-4.3-1.8-7-5.3-7-9.5V6l7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    sparkles: (
      <>
        <path d="m12 3-1.1 5.2L6 10l4.9 1.8L12 17l1.1-5.2L18 10l-4.9-1.8L12 3Z" />
        <path d="m19 14-.6 2.4L16 17l2.4.6L19 20l.6-2.4L22 17l-2.4-.6L19 14ZM5 3l-.5 2L2.5 5.5l2 .5L5 8l.5-2 2-.5-2-.5L5 3Z" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7v5l3.5 2" />
      </>
    ),
    folder: (
      <>
        <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    download: (
      <>
        <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 17v3h16v-3" />
      </>
    ),
    external: (
      <>
        <path d="M14 4h6v6M20 4l-9 9" />
        <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
      </>
    ),
    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),
    check: <path d="m5 12 4.5 4.5L19 7" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 7.5h.01" />
      </>
    ),
    activity: (
      <>
        <path d="M3 12h4l2.5-6 5 12 2.5-6H21" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1 1.1 1.9-1.8 1.8-2-1.1a7.7 7.7 0 0 1-1.7.7l-.6 2.2h-2.6l-.6-2.2a7.7 7.7 0 0 1-1.7-.7l-2 1.1-1.8-1.8 1.1-2a7.7 7.7 0 0 1-.7-1.7l-2.2-.6v-2.6l2.2-.6a7.7 7.7 0 0 1 .7-1.7l-1.1-2 1.8-1.8 2 1.1a7.7 7.7 0 0 1 1.7-.7l.6-2.2h2.6l.6 2.2a7.7 7.7 0 0 1 1.7.7l2-1.1 1.8 1.8-1.1 2a7.7 7.7 0 0 1 .7 1.7l2.2.6v2.6l-2.2.6a7.7 7.7 0 0 1-.6 1.7Z" />
      </>
    ),
    command: (
      <>
        <path d="M9 7V5a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v14a2 2 0 1 0 2-2H7a2 2 0 1 0 2 2V7Z" />
      </>
    ),
    edit: (
      <>
        <path d="m14.5 6.5 3 3M4 20l4.5-.8L19 8.7a2.12 2.12 0 0 0-3-3L5.5 16.2 4 20Z" />
      </>
    ),
    archive: (
      <>
        <path d="M4 7h16v13H4zM3 4h18v3H3zM9 11h6" />
      </>
    ),
    restore: (
      <>
        <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" />
      </>
    ),
    x: <path d="m6 6 12 12M18 6 6 18" />,
    tag: (
      <>
        <path d="m20 13-7 7-10-10V3h7l10 10Z" />
        <circle cx="7.5" cy="7.5" r="1" />
      </>
    ),
    filter: (
      <>
        <path d="M4 6h16M7 12h10M10 18h4" />
      </>
    ),
    alert: (
      <>
        <path d="M12 3 22 20H2L12 3Z" />
        <path d="M12 9v5M12 17.5h.01" />
      </>
    ),
    key: (
      <>
        <circle cx="7.5" cy="16.5" r="4" />
        <path d="m10.5 13.5 9-9M17 4l3 3M14.5 6.5 16.5 8.5" />
      </>
    ),
    plug: (
      <>
        <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8Z" />
        <path d="M12 16v5" />
      </>
    ),
    eye: (
      <>
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    pause: (
      <>
        <rect x="6" y="5" width="4" height="14" rx="1.2" />
        <rect x="14" y="5" width="4" height="14" rx="1.2" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="3.8" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
      </>
    )
  };

  return <svg {...common}>{paths[name]}</svg>;
}

export const navItems: { page: Page; label: string; icon: IconName }[] = [
  { page: "overview", label: "Overview", icon: "overview" },
  { page: "memory", label: "Memory", icon: "memory" },
  { page: "connections", label: "Connections", icon: "connections" },
  { page: "privacy", label: "Privacy", icon: "privacy" }
];

export function Brand() {
  return (
    <a className="brand" href="/app" aria-label="NEURON overview">
      <span className="brand-mark">
        <Icon name="command" size={18} />
      </span>
      <span className="brand-name">
        neuron<span>.</span>
      </span>
    </a>
  );
}

export function StatusDot({ tone = "muted" }: { tone?: "muted" | "success" | "warning" }) {
  return <span className={`status-dot status-dot--${tone}`} aria-hidden="true" />;
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {action ? <div className="page-heading-action">{action}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  note
}: {
  icon: IconName;
  title: string;
  description: string;
  note?: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Icon name={icon} size={22} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {note ? <span className="empty-state-note">{note}</span> : null}
    </div>
  );
}
