import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { AppProvider } from "./state";
import { App } from "./App";

afterEach(cleanup);

test("mounts to the login screen in demo/mock mode", async () => {
  render(
    <AppProvider>
      <App />
    </AppProvider>,
  );
  await waitFor(() => expect(screen.getByText(/Discovery 2 Td5 diagnostics/i)).toBeInTheDocument());
  // mock backend advertises demo mode
  expect(screen.getByText(/Demo mode/i)).toBeInTheDocument();
});
