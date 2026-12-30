type DisplayNameItem = {
  name: string;
  base?: string | null;
};

/** Keep legacy "Rags" saves readable while showing the current item name. */
export function getItemDisplayName(item: DisplayNameItem): string {
  const name = item.name.trim();
  const hasLegacyRagsBase = item.base?.trim().toLowerCase() === "rags";
  if (!hasLegacyRagsBase && !/\brags$/i.test(name)) return item.name;
  if (/\brags$/i.test(name)) return name.replace(/\brags$/i, "Cloth");
  return "Cloth";
}
