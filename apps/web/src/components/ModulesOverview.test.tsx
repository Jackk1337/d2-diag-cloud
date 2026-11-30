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
  fireEvent.click(screen.getAllByText("Known fields (6)")[0]!); // ACE (first of the two 6-field modules)
  expect(screen.getAllByText(/lateral accelerometer/i).length).toBeGreaterThan(0);
});

test("BCU expands to show capabilities with their lock status", () => {
  render(<ModulesOverview />);
  // SLABS + BCU both have capabilities; BCU is the second "Capabilities" toggle
  fireEvent.click(screen.getAllByText("Capabilities")[1]!);
  expect(screen.getByText(/up to 4 keys/i)).toBeInTheDocument();
  expect(screen.getAllByText("Needs security unlock").length).toBeGreaterThan(0);
  expect(screen.getByText("Immobiliser state")).toBeInTheDocument(); // known field still shown
});
