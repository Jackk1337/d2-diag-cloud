import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TD5_SWITCHES, type Snapshot } from "@d2/shared";
import { SwitchPanel } from "./SwitchPanel";

afterEach(cleanup);

function signals(overrides: Record<string, number>): Snapshot["signals"] {
  return Object.fromEntries(
    TD5_SWITCHES.map((s) => [s.name, { v: overrides[s.name] ?? 0, u: "", s: null, c: "kandidat" as const }]),
  );
}

test("shows the unconfirmed banner and switch labels", () => {
  render(<SwitchPanel signals={signals({})} />);
  expect(screen.getByText(/unconfirmed/i)).toBeInTheDocument();
  expect(screen.getByText("Brake switch 1")).toBeInTheDocument();
  expect(screen.getByText("A/C fan drive")).toBeInTheDocument();
});

test("maps raw 0/1 to each switch's off/on labels", () => {
  render(<SwitchPanel signals={signals({ brake_1: 1, transfer_ratio: 1, gearbox_pos: 1 })} />);
  expect(screen.getAllByText("ON").length).toBeGreaterThan(0); // brake_1 active
  expect(screen.getByText("HIGH")).toBeInTheDocument(); // transfer_ratio
  expect(screen.getByText("DRIVE")).toBeInTheDocument(); // gearbox_pos
});

test("shows a dash when a switch value is absent", () => {
  render(<SwitchPanel signals={{}} />);
  expect(screen.getAllByText("—").length).toBe(TD5_SWITCHES.length);
});
