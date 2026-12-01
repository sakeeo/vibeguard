import { describe, expect, it } from "vitest";
import { headlessShellDir } from "./doctor.js";

describe("headlessShellDir", () => {
  it("Linux/macOS: revisi sama, folder headless shell", () => {
    expect(headlessShellDir("/home/u/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome")).toBe(
      "/home/u/.cache/ms-playwright/chromium_headless_shell-1255",
    );
  });

  it("Windows: pemisah backslash", () => {
    expect(headlessShellDir("C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe")).toBe(
      "C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1255",
    );
  });

  it("path tak dikenal → undefined", () => {
    expect(headlessShellDir("/usr/bin/google-chrome")).toBeUndefined();
  });
});
