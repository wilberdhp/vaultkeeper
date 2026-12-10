"use client";

// F2-05 — Listado con búsqueda local (en memoria) y filtros por tipo,
// categoría, carpeta, etiqueta y favoritos; vista de papelera integrada.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Star, Trash2 } from "lucide-react";
import { ITEM_TYPES } from "@/modules/vault/item-payloads";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function ItemList({ trash = false }: { trash?: boolean }) {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const categories = useVaultStore((s) => s.categories);
  const folders = useVaultStore((s) => s.folders);
  const tags = useVaultStore((s) => s.tags);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [folderFilter, setFolderFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.deleted !== trash) return false;
      if (typeFilter !== "" && item.itemType !== typeFilter) return false;
      if (categoryFilter !== "" && item.categoryId !== categoryFilter) return false;
      if (folderFilter !== "" && item.folderId !== folderFilter) return false;
      if (tagFilter !== "" && !item.tagIds.includes(tagFilter)) return false;
      if (favoritesOnly && !item.favorite) return false;
      if (q !== "") {
        const haystack = [item.title, ...Object.values(item.payload).map(String)]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, trash, typeFilter, categoryFilter, folderFilter, tagFilter, favoritesOnly, query]);

  const categoryLabel = (systemKey: string | null, name: string | null): string =>
    systemKey !== null ? t(`cat.${systemKey}`) : (name ?? "—");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <input
          className="vk-input"
          type="search"
          placeholder={t("vault.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <select className="vk-input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">{t("vault.filter.type")}</option>
            {ITEM_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`type.${type}`)}
              </option>
            ))}
          </select>
          <select className="vk-input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">{t("vault.filter.category")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c.systemKey, c.name)}
              </option>
            ))}
          </select>
          <select className="vk-input" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
            <option value="">{t("vault.filter.folder")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <select className="vk-input" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
            <option value="">{t("vault.filter.tag")}</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          <label className="vk-input flex items-center gap-2 !py-0 text-sm">
            <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
            <Star size={14} />
          </label>
        </div>
        <p className="vk-muted text-xs">{t("vault.itemsCount", { count: filtered.length })}</p>
      </div>

      {filtered.length === 0 ? (
        <p className="vk-muted text-sm">{t("vault.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtered.map((item) => (
            <li key={item.id} className="vk-panel rounded-xl px-4 py-3">
              <Link href={trash ? "#" : `/vault/${item.id}`} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {item.favorite && !trash && <Star size={14} className="mr-2 inline text-[var(--vk-warning)]" />}
                    {item.title}
                    {trash && <Trash2 size={14} className="mr-2 inline text-[var(--vk-danger)]" />}
                  </p>
                  <p className="vk-muted mt-0.5 text-xs">
                    {t(`type.${item.itemType}`)}
                    {item.categoryId !== null &&
                      " · " +
                        categoryLabel(
                          categories.find((c) => c.id === item.categoryId)?.systemKey ?? null,
                          categories.find((c) => c.id === item.categoryId)?.name ?? null,
                        )}
                  </p>
                </div>
                {trash && item.deletedAt !== null && (
                  <DeleteActions itemId={item.id} />
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeleteActions({ itemId }: { itemId: string }) {
  const { t } = useI18n();
  const refresh = useVaultStore((s) => s.refresh);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="vk-btn-primary text-sm"
        onClick={(e) => {
          e.preventDefault();
          void (async () => {
            const { restoreItem } = await import("@/lib/client/api");
            try {
              await restoreItem(itemId);
              await refresh();
            } catch {
              setError(t("errors.generic"));
            }
          })();
        }}
      >
        {t("common.restore")}
      </button>
      {error !== null && <p className="vk-danger text-xs">{error}</p>}
    </div>
  );
}
