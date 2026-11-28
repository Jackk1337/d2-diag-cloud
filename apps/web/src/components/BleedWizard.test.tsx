import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SERVICE_ITEMS } from "@d2/shared";
import { AppProvider } from "../state";
import { ToastProvider } from "./Toast";
import { BleedWizard } from "./BleedWizard";

afterEach(cleanup);

const bleed = SERVICE_ITEMS.find((s) => s.id === "bleed_module")!;

function renderWizard() {
  return render(
    <AppProvider>
      <ToastProvider>
        <BleedWizard item={bleed} onClose={() => {}} />
      </ToastProvider>
    </AppProvider>,
  );
}

test("wizard shows intro gated behind preconditions", () => {
  renderWizard();
  expect(screen.getByText("ABS Modulator Bleed")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /tick all to start/i })).toBeInTheDocument();
});

test("ticking all preconditions enables Start", () => {
  renderWizard();
  screen.getAllByRole("checkbox").forEach((cb) => fireEvent.click(cb));
  expect(screen.getByRole("button", { name: /^start$/i })).toBeEnabled();
});
