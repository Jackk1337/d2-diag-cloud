import { afterEach, beforeEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppProvider } from "./state";
import { ConnectProvider, ConnectWizard } from "./connect";
import { getBackend } from "./backend";
import type { MockBackend } from "./backend/mock";

const mock = () => getBackend() as MockBackend;

beforeEach(async () => {
  localStorage.clear();
  await mock().disconnect();
  mock().simulateNoCable = false;
  mock().simulateNoCar = false;
});
afterEach(cleanup);

function renderWizard() {
  return render(
    <AppProvider>
      <ConnectProvider>
        <ConnectWizard />
      </ConnectProvider>
    </AppProvider>,
  );
}

test("finds the cable and connects step by step", async () => {
  renderWizard();
  await waitFor(() => expect(screen.getByText("/dev/ttyUSB0")).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  await waitFor(() => expect(screen.getByText(/Connected to Engine/)).toBeInTheDocument(), { timeout: 4000 });
  expect(screen.getByText("Cable plugged into the car")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /show live data/i })).toBeInTheDocument();
});

test("no cable → plain-English problem and Connect disabled", async () => {
  mock().simulateNoCable = true;
  renderWizard();
  await waitFor(() => expect(screen.getByText("No diagnostic cable found")).toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
});

test("car not answering → explains the ignition and offers a retry", async () => {
  mock().simulateNoCar = true;
  renderWizard();
  await waitFor(() => expect(screen.getByText("/dev/ttyUSB0")).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  await waitFor(() => expect(screen.getByText(/didn't answer/)).toBeInTheDocument(), { timeout: 4000 });
  expect(screen.getByText(/position II/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
});

test("remembers the chosen module", async () => {
  renderWizard();
  fireEvent.click(screen.getByRole("button", { name: /ABS \/ Suspension/ }));
  expect(JSON.parse(localStorage.getItem("d2-connect")!).module).toBe("slabs");
});
