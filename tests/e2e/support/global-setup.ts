import { createE2eFixtures } from "./db";

export default async function globalSetup() {
  await createE2eFixtures();
}
