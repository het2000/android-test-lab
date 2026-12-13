// @vitest-environment jsdom
import { expect, it, vi } from "vitest";

it("shows the plate hint only when empty and blurred and clears in one tap", async () => {
  HTMLElement.prototype.scrollTo = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = '<div id="root"></div>';
  // The shipped UI is a standalone JavaScript bundle with its own React root.
  const app = "../public/original-app.js";
  await import(app);
  const plate = await vi.waitFor(() => {
    const field = document.querySelector<HTMLInputElement>("#opponent-plate");
    expect(field).toBeTruthy();
    return field!;
  });
  const clear = () => document.querySelector<HTMLButtonElement>(".plate-clear");
  expect(plate.value).toBe("");
  expect(plate.placeholder).toBe("KA 0007 XB");
  expect(clear()).toBeNull();
  plate.focus();
  await vi.waitFor(() => expect(plate.placeholder).toBe(""));

  // Use the native setter so React detects the input event as a user edit.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(plate, "aa 1234 bb");
  plate.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => expect(plate.value).toBe("AA1234BB"));
  plate.blur();
  await vi.waitFor(() => expect(clear()?.type).toBe("button"));
  expect(plate.placeholder).toBe("");
  clear()!.click();
  await vi.waitFor(() => expect(plate.value).toBe(""));
  expect(clear()).toBeNull();
  expect(document.activeElement).toBe(plate);
  expect(plate.placeholder).toBe("");
  plate.blur();
  await vi.waitFor(() => expect(plate.placeholder).toBe("KA 0007 XB"));
});
