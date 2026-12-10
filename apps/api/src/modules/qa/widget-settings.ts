import { EntityManager } from "typeorm";
import { z } from "zod";

export const widgetSettingsSchema = z.object({
  label: z.string().trim().min(1).max(42),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  position: z.enum(["left", "right"]),
  requireExpected: z.boolean(),
  requireSteps: z.boolean(),
});

export type WidgetSettings = z.infer<typeof widgetSettingsSchema>;
export const widgetDefaults: WidgetSettings = {
  label: "Report issue",
  color: "#3b6cf6",
  position: "right",
  requireExpected: false,
  requireSteps: false,
};

export async function readWidgetSettings(db: EntityManager, projectId: string) {
  const [row]: { settings: WidgetSettings }[] = await db.query(
    'SELECT "settings" FROM "QaWidget" WHERE "projectId" = $1',
    [projectId],
  );
  return row?.settings ?? null;
}
