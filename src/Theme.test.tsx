import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { setThemeChoice } from "./theme/theme";

type User = ReturnType<typeof userEvent.setup>;

async function openCampaign(user: User, name = "Alpha") {
  await user.type(await screen.findByRole("textbox", { name: /new campaign name/i }), name);
  await user.click(screen.getByRole("button", { name: /create campaign/i }));
  await screen.findByText(name);
  await user.click(within(screen.getByRole("listitem", { name })).getByRole("button", { name: /open/i }));
  await screen.findByRole("heading", { name: /dashboard/i });
}

const themeButton = () => screen.getByRole("button", { name: /^theme:/i });
const rootTheme = () => document.documentElement.dataset.theme;

/** A controllable prefers-color-scheme: dark query. */
function stubDarkQuery(dark: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: dark, media: "(prefers-color-scheme: dark)",
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  vi.stubGlobal("matchMedia", () => mql);
  return { set(next: boolean) { mql.matches = next; act(() => listeners.forEach((cb) => cb())); } };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("Theme button", () => {
  it("starts on the computer's setting and toggles Day ↔ Night, saying the current Theme", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCampaign(user);
    expect(themeButton()).toHaveAccessibleName("Theme: Day (click for Night)");
    expect(themeButton()).toHaveAttribute("title", "Theme: Day (click for Night)");
    expect(rootTheme()).toBe("day"); // no matchMedia in jsdom: treated as not dark

    await user.click(themeButton());
    expect(themeButton()).toHaveAccessibleName("Theme: Night (click for Day)");
    expect(rootTheme()).toBe("night");
    expect(document.documentElement.style.colorScheme).toBe("dark");

    await user.click(themeButton());
    expect(themeButton()).toHaveAccessibleName("Theme: Day (click for Night)");
    expect(rootTheme()).toBe("day");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("starts in Night on a dark computer, and the first click goes to Day", async () => {
    stubDarkQuery(true);
    const user = userEvent.setup();
    render(<App />);
    await openCampaign(user);
    expect(rootTheme()).toBe("night");
    expect(themeButton()).toHaveAccessibleName("Theme: Night (click for Day)");
    await user.click(themeButton());
    expect(rootTheme()).toBe("day");
  });

  it("keeps the choice on this device across a reload", async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await openCampaign(user);
    await user.click(themeButton());
    first.unmount();

    render(<App />);
    await user.click(within(await screen.findByRole("listitem", { name: "Alpha" })).getByRole("button", { name: /open/i }));
    expect(await screen.findByRole("button", { name: "Theme: Night (click for Day)" })).toBeInTheDocument();
    expect(rootTheme()).toBe("night");
  });

  it("follows a Theme change made in another tab", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCampaign(user);
    act(() => setThemeChoice("night"));
    expect(themeButton()).toHaveAccessibleName("Theme: Night (click for Day)");
    expect(rootTheme()).toBe("night");
  });

  it("with no choice yet, switches when the computer switches light/dark", async () => {
    const os = stubDarkQuery(false);
    const user = userEvent.setup();
    render(<App />);
    await openCampaign(user);
    expect(rootTheme()).toBe("day");
    os.set(true);
    expect(rootTheme()).toBe("night");
    await user.click(themeButton()); // Day chosen: the computer no longer matters
    expect(rootTheme()).toBe("day");
    os.set(false);
    os.set(true);
    expect(rootTheme()).toBe("day");
  });

  it("does not take a keyboard shortcut", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openCampaign(user);
    expect(themeButton()).not.toHaveAttribute("aria-keyshortcuts");
    await user.keyboard("t");
    expect(themeButton()).toHaveAccessibleName("Theme: Day (click for Night)");
  });

  it("is on the Campaign picker too, and the choice carries into the Campaign", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: /choose a campaign/i });
    await user.click(themeButton());
    expect(themeButton()).toHaveAccessibleName("Theme: Night (click for Day)");
    expect(rootTheme()).toBe("night");
    await openCampaign(user);
    expect(themeButton()).toHaveAccessibleName("Theme: Night (click for Day)");
  });
});
