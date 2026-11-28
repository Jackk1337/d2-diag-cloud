import type { SVGProps } from "react";

/** Inline, currentColor stroke icons — themeable and crisp at any size. */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
});

export function IconHome({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>);
}
export function IconGauge({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M12 13l4-3" /><path d="M4 18a8 8 0 1 1 16 0" /><circle cx="12" cy="13" r="1.2" fill="currentColor" stroke="none" /></svg>);
}
export function IconAlert({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 9v5" /><circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" /></svg>);
}
export function IconWrench({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M14.5 6a3.5 3.5 0 0 0-4.6 4.3L3 17.2 6.8 21l6.9-6.9A3.5 3.5 0 0 0 18 9.5l-2.4 2.4-2.1-2.1L15.9 7.4A3.5 3.5 0 0 0 14.5 6Z" /></svg>);
}
export function IconRecord({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" /></svg>);
}
export function IconSettings({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></svg>);
}
export function IconCar({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M3 13l2-5a2 2 0 0 1 1.9-1.3h10.2A2 2 0 0 1 19 8l2 5" /><path d="M3 13h18v4H3z" /><circle cx="7" cy="17.5" r="1.4" /><circle cx="17" cy="17.5" r="1.4" /></svg>);
}
export function IconSun({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></svg>);
}
export function IconMoon({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z" /></svg>);
}
export function IconMonitor({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 16v4" /></svg>);
}
export function IconPlus({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>);
}
export function IconTrash({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></svg>);
}
export function IconDownload({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M12 3v12M7 11l5 5 5-5M4 21h16" /></svg>);
}
export function IconClose({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>);
}
export function IconCheck({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M5 12.5 10 17l9-10" /></svg>);
}
export function IconLogout({ size = 24, ...p }: P) {
  return (<svg {...base(size)} {...p}><path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M9 12h11M16 8l4 4-4 4" /></svg>);
}
