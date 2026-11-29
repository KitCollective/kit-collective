/**
 * ThreadRow moved to `@/inbox/thread-row`. The own jersey page still reads the time from here;
 * delete this file once that import points at `@/inbox/thread-time`.
 */
export { formatThreadTime } from "@/inbox/thread-time";
