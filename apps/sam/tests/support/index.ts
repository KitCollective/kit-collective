// The fakes every Sam ticket reuses. Recording only: no network, no logic of a later ticket.
export { type FakeClock, fakeClock } from "./clock.js";
export { type FakeGitHub, fakeGitHub, type PullRequestEvent } from "./github.js";
export { type FakeSlack, fakeSlack, type PostedMessage } from "./slack.js";
export { type FakeT3, fakeT3, type Session } from "./t3.js";
