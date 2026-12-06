import { describe, expect, it } from "vitest";
import { afterTurnOn, leaveTap, stageBack, turnOnAction } from "../../src/capture/stage-leave";

describe("stageBack: what the stage's back means", () => {
  it("is Luk while photos are still going up, as before", () => {
    expect(stageBack({ uploaded: false, working: true, push: "on" })).toBe("close");
    expect(stageBack({ uploaded: false, working: true, push: "off" })).toBe("close");
  });

  it("is 'Gå ud – vi giver besked' once every photo is up and Vision still works", () => {
    expect(stageBack({ uploaded: true, working: true, push: "on" })).toBe("leave");
    expect(stageBack({ uploaded: true, working: true, push: "off" })).toBe("leave");
    expect(stageBack({ uploaded: true, working: true, push: "blocked" })).toBe("leave");
    // Before the phone has answered whether push is on, the tap asks first.
    expect(stageBack({ uploaded: true, working: true, push: null })).toBe("leave");
  });

  it("is Luk again once nothing is left to tell about", () => {
    expect(stageBack({ uploaded: true, working: false, push: "on" })).toBe("close");
  });

  it("is Luk where there is no push at all, so no promise is made", () => {
    expect(stageBack({ uploaded: true, working: true, push: "unavailable" })).toBe("close");
  });
});

describe("leaveTap: a tap on back", () => {
  it("closes as before when back is Luk, whatever push says", () => {
    expect(leaveTap({ back: "close", push: "off" })).toBe("close");
    expect(leaveTap({ back: "close", push: "on" })).toBe("close");
  });

  it("leaves at once when push reaches this phone", () => {
    expect(leaveTap({ back: "leave", push: "on" })).toBe("leave");
  });

  it("asks for push first when it is off, blocked or not known yet", () => {
    expect(leaveTap({ back: "leave", push: "off" })).toBe("ask");
    expect(leaveTap({ back: "leave", push: "blocked" })).toBe("ask");
    expect(leaveTap({ back: "leave", push: null })).toBe("ask");
  });
});

describe("the push sheet", () => {
  it("asks the system while it may, and opens the phone's settings once it said no", () => {
    expect(turnOnAction("off")).toBe("prompt");
    expect(turnOnAction(null)).toBe("prompt");
    expect(turnOnAction("blocked")).toBe("settings");
  });

  it("lets the Collector out only once push reaches the phone; otherwise they stay", () => {
    expect(afterTurnOn("on")).toBe("leave");
    expect(afterTurnOn("off")).toBe("stay");
    expect(afterTurnOn("blocked")).toBe("stay");
  });
});
