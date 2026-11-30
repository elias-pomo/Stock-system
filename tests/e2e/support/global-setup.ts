import { createE2eHawken } from "./db";

export default async function globalSetup() {
  await createE2eHawken();
}
