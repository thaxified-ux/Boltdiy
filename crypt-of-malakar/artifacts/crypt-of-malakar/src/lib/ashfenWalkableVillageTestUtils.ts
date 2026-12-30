import type { Page } from "playwright-core";
import { getAshfenDialogue } from "./ashfenVillage";
import {
  ASHFEN_VILLAGERS,
  findNearbyAshfenTarget,
  isAshfenVillagePositionBlocked,
} from "./ashfenWalkableVillage";
import { paginateDialogueText } from "./village/dialoguePages";

function approachPositionFor(id: string) {
  const villager = ASHFEN_VILLAGERS.find((candidate) => candidate.id === id);
  if (!villager) throw new Error(`Missing Ashfen villager: ${id}`);
  const offsets = [
    [16, 0], [-16, 0], [0, 16], [0, -16],
    [16, 16], [-16, 16], [16, -16], [-16, -16],
    [24, 0], [-24, 0], [0, 24], [0, -24],
  ];
  const position = offsets.map(([dx, dy]) => ({
    x: villager.x + dx,
    y: villager.y + dy,
  })).find(({ x, y }) =>
    !isAshfenVillagePositionBlocked(x, y, ASHFEN_VILLAGERS, false) &&
    findNearbyAshfenTarget(x, y, false) === id,
  );
  if (!position) throw new Error(`No walkable approach found for ${id}`);
  return position;
}

/** Legacy test helper retained for browser suites; controls tutorial was removed. */
export async function skipControlsTutorial(page: Page) {
  const tutorial = page.getByTestId("controls-tutorial");
  if (!(await tutorial.isVisible().catch(() => false))) return;
  await tutorial.waitFor({ state: "visible" });
  await tutorial.getByRole("button", { name: "SKIP" }).click();
  await tutorial.waitFor({ state: "detached" });
}

/** Complete Elder Maren's first conversation and open class selection at Brannoch. */
async function talkToVillageCharacter(page: Page) {
  const talkButton = page.getByRole("button", { name: "Talk" });
  if (await talkButton.isVisible().catch(() => false)) {
    await talkButton.click();
    return;
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const dialogue = page.getByTestId("village-dialogue");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.keyboard.press("Enter");
    try {
      await dialogue.waitFor({ state: "visible", timeout: 1_500 });
      return;
    } catch {
      await page.waitForTimeout(50);
    }
  }
  await dialogue.waitFor({ state: "visible" });
}

export async function openVillageClassSelection(page: Page) {
  await skipControlsTutorial(page);
  const arrival = page.getByTestId("ashfen-arrival");
  if (await arrival.isVisible().catch(() => false)) {
    await arrival.click();
    await arrival.waitFor({ state: "hidden" });
  }
  await page.waitForFunction(() => {
    const state = (window as any).__game?.current;
    return Boolean(state?.villageOpen && state?.walkableVillage);
  });
  const progress = await page.evaluate(() => {
    const state = (window as any).__game.current;
    return { elderSpokenTo: state.elderSpokenTo, classChosen: state.classChosen };
  });
  if (progress.classChosen) return;

  const advanceDialogue = async (text: string) => {
    const pageCount = paginateDialogueText(text, 160).length;
    for (let index = 0; index < pageCount; index += 1) {
      await page.getByTestId("village-dialogue-advance").click();
      await page.getByTestId("village-dialogue-advance").click();
    }
  };

  if (!progress.elderSpokenTo) {
    const elder = approachPositionFor("elder");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
    }, elder);
    await talkToVillageCharacter(page);
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await advanceDialogue(getAshfenDialogue("elder").text);
    const acceptQuest = page.getByTestId("village-accept-quest");
    if (await acceptQuest.count()) {
      await acceptQuest.click();
      await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
      await page.getByTestId("village-quest-close").click();
    } else {
      const openQuestLog = page.getByTestId("village-open-quest-log");
      if (await openQuestLog.count()) await openQuestLog.click();
    }
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await page.getByTestId("village-dialogue-close").click();
  }

  const smith = approachPositionFor("smith");
  await page.evaluate(({ x, y }) => {
    const state = (window as any).__game.current;
    state.hero.x = x;
    state.hero.y = y;
  }, smith);
  await talkToVillageCharacter(page);
  await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
  const smithText = "So the elder sent you. Every hero needs a path — choose yours.";
  await advanceDialogue(smithText);
  await page.getByTestId("class-option-warrior").waitFor({ state: "visible" });
}

/** Pick a class through Brannoch's in-village flow after starting a new run. */
export async function chooseVillageClass(
  page: Page,
  classId: "warrior" | "ranger" | "arcanist" = "warrior",
) {
  await openVillageClassSelection(page);
  const current = await page.evaluate(() => {
    const state = (window as any).__game.current;
    return { classChosen: state.classChosen, classId: state.hero.classId };
  });
  if (current.classChosen) {
    if (current.classId !== classId) {
      throw new Error(`Expected ${classId}, but the current run already chose ${current.classId}`);
    }
    if (classId !== "warrior") await dismissClassWelcomeDialogue(page);
    return;
  }
  await page.getByTestId(`class-option-${classId}`).click();
  await page.waitForFunction((selectedClass) => {
    const state = (window as any).__game?.current;
    return Boolean(state?.classChosen && state?.hero?.classId === selectedClass);
  }, classId);
  if (classId === "warrior") await dismissWarriorGiftDialogue(page, true);
  else await dismissClassWelcomeDialogue(page);
}

async function dismissClassWelcomeDialogue(page: Page) {
  const dialogue = page.getByTestId("village-dialogue");
  if (await dialogue.isVisible().catch(() => false)) {
    const closeButton = dialogue.getByTestId("village-dialogue-close");
    if (await closeButton.isVisible().catch(() => false)) {
      await closeButton.click();
    } else {
      await page.getByTestId("village-dialogue-advance").click();
    }
    await page.waitForFunction(() =>
      !(window as any).__game?.current?.villageConversationOpen,
    );
  }
  const inventory = page.getByTestId("inventory-panel");
  if (await inventory.isVisible().catch(() => false)) {
    await inventory.getByRole("button", { name: "CLOSE" }).click();
    await inventory.waitFor({ state: "hidden" });
  }
}

async function dismissWarriorGiftDialogue(page: Page, expected = false) {
  const giftLine = page
    .getByTestId("village-dialogue")
    .getByText("Take these. They'll keep you alive.");
  if (expected) await giftLine.waitFor({ state: "visible" });
  else if (!(await giftLine.isVisible().catch(() => false))) return;
  await page.getByTestId("village-dialogue-advance").click();
  await page.waitForFunction(() =>
    !(window as any).__game?.current?.villageConversationOpen,
  );
}

/** Move an already-started new run from its arrival card through Ashfen's gate. */
export async function enterD1FromAshfen(page: Page) {
  await openVillageClassSelection(page);
  const classOption = page.getByTestId("class-option-warrior");
  if (await classOption.count()) {
    await classOption.click();
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.classChosen));
    await dismissWarriorGiftDialogue(page, true);
  } else {
    await dismissClassWelcomeDialogue(page);
  }
  await page.evaluate(() => {
    const state = (window as any).__game.current;
    state.hero.x = 192;
    state.hero.y = 91.7;
  });
  await page.waitForFunction(() =>
    (window as any).__game?.current?.nearbyVillageTarget === "bellTower",
  );
  const enterTowerButton = page.getByRole("button", { name: "Enter bell tower" });
  if (await enterTowerButton.isVisible().catch(() => false)) {
    await enterTowerButton.click();
  } else {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Enter");
  }
  await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
  await page.getByTestId("village-enter-crypt").click();
  await page.waitForFunction(() => {
    const state = (window as any).__game?.current;
    return Boolean(state?.hero && state.depth === 1 && !state.villageOpen);
  });
}
