import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ModulesOverview } from "./ModulesOverview";

afterEach(cleanup);

test("lists every vehicle module with a support badge", () => {
  render(<ModulesOverview />);
  expect(screen.getByText("Engine (Td5)")).toBeInTheDocument();
  expect(screen.getByText("ACE (active roll control)")).toBeInTheDocument();
  // live + read-only + needs-capture badges all appear
  expect(screen.getAllByText("Live").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Needs capture").length).toBeGreaterThan(0);
});

test("a reference module expands to show its known fields", () => {
  render(<ModulesOverview />);
  // BCU is the only module with exactly 3 known fields → unambiguous toggle
  fireEvent.click(screen.getByText("Known fields (3)"));
  expect(screen.getByText("Immobiliser state")).toBeInTheDocument();
});
