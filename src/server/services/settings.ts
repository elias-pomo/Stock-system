import "server-only";

import { assertCan } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import { getBusinessProfile, updateBusinessSettings } from "@/server/db/businesses";
import { inTransaction } from "@/server/db/transaction";
import { parseBusinessSettings } from "@/server/validation/business";
import { updateSettingsSchema } from "@/server/validation/sales";

import { audit } from "./audit";
import { requireBusiness } from "./context";

/** Configuración del propio negocio (para la caja y el ticket). */
export async function getMySettings(session: AppSession) {
  const { businessId } = requireBusiness(session);
  const profile = await getBusinessProfile(businessId);
  return {
    businessName: profile?.name ?? "",
    timezone: profile?.timezone ?? "America/Argentina/Tucuman",
    settings: parseBusinessSettings(profile?.settings),
  };
}

/** Cambia las opciones de caja y ticket. Conserva el resto de la configuración. */
export async function updateMySettings(session: AppSession, input: unknown) {
  assertCan(session, "settings.manage");
  const { businessId, userId } = requireBusiness(session);
  const changes = updateSettingsSchema.parse(input);

  await inTransaction(async (tx) => {
    const profile = await getBusinessProfile(businessId, tx);
    const before = parseBusinessSettings(profile?.settings);
    const after = { ...before, ...changes };
    await updateBusinessSettings(tx, businessId, after);
    await audit(
      {
        businessId,
        userId,
        action: "settings.update",
        entity: "business",
        entityId: businessId,
        before,
        after,
      },
      tx,
    );
  });
}
