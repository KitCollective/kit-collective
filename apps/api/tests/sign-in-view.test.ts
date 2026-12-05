import { describe, expect, it } from "vitest";
import { deviceOf, maskAddress } from "../dist/identity/sign-in-view.js";

/** How a sign-in's address and device read on the Security place (ticket 49). */
describe("A sign-in's masked address", () => {
  it.each([
    ["203.0.113.42", "203.0.113.x"],
    ["::ffff:198.51.100.7", "198.51.100.x"],
    ["::FFFF:198.51.100.7", "198.51.100.x"],
    ["2001:db8:85a3:1:2:3:4:5", "2001:db8:85a3::x"],
    ["2001:DB8::1", "2001:db8::x"],
    ["::1", "0::x"],
    [null, null],
    ["", null],
    ["not an address", null],
    ["999.1.1.1", null],
  ])("shows %s as %s", (address, masked) => {
    expect(maskAddress(address)).toBe(masked);
  });
});

describe("A sign-in's device", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone"],
    ["Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", "iPad"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8)", "Android"],
    ["okhttp/4.12.0", "Android"],
    ["KitCollective/1 CFNetwork/1494.0.7 Darwin/23.4.0", "iOS"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)", "Mac"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Windows"],
    ["Mozilla/5.0 (X11; Linux x86_64)", "Linux"],
    ["curl/8.4.0", null],
    [null, null],
    ["", null],
  ])("reads %s as %s", (userAgent, device) => {
    expect(deviceOf(userAgent)).toBe(device);
  });
});
