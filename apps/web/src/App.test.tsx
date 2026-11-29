import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { SettingsProvider } from "./settings";
import { AppProvider } from "./state";
import { App } from "./App";

afterEach(cleanup);

test("mounts straight into the shell (no login) in mock mode", async () => {
  render(
    <SettingsProvider>
      <AppProvider>
        <App />
      </AppProvider>
    </SettingsProvider>,
  );
  // home screen heading + nav are present once the shell renders
  await waitFor(() => expect(screen.getByText(/Discovery 2 Td5/i)).toBeInTheDocument());
  expect(screen.getAllByText(/Live Data/i).length).toBeGreaterThan(0);
});
