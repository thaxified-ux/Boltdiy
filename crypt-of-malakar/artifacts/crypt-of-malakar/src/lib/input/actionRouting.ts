export type ActionButtonContext = {
  introOpen: boolean;
  optionsOpen: boolean;
  screen: string;
  classSelectOpen: boolean;
  isVillage: boolean;
};

export type ActionButtonRoute =
  | { kind: "none" }
  | { kind: "menu"; screen: "options" | "title"; classSelectOpen: boolean }
  | { kind: "village" }
  | { kind: "attack" };

/**
 * Resolves the existing primary action button destination without performing
 * the action. Keeping this decision pure makes keyboard and touch routing agree.
 */
export function resolveActionButtonRoute(
  context: ActionButtonContext,
): ActionButtonRoute {
  if (context.introOpen) return { kind: "none" };
  if (context.optionsOpen) {
    return { kind: "menu", screen: "options", classSelectOpen: context.classSelectOpen };
  }
  if (context.screen === "title" || context.classSelectOpen) {
    return { kind: "menu", screen: "title", classSelectOpen: context.classSelectOpen };
  }
  if (context.isVillage) return { kind: "village" };
  return { kind: "attack" };
}
