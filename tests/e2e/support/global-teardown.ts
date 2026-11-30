import { cleanupE2eData } from "./db";

export default async function globalTeardown() {
  await cleanupE2eData();
}
