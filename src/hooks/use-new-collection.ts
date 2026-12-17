import { useNavigate } from "@tanstack/react-router";

import { useEditAssets } from "@/lib/api/assets";
import { useSaveCollection } from "@/lib/api/collections";
import { reported } from "@/lib/query-client";
import { uiStore } from "@/stores/ui-store";

/** Make a collection, put `ids` in it, and open it with its name ready to type. */
export function useNewCollection() {
  const saveCollection = useSaveCollection();
  const editAssets = useEditAssets();
  const navigate = useNavigate();

  const create = async (ids: number[]) => {
    const collection = await saveCollection.mutateAsync({
      id: "",
      name: "New collection",
      kind: "shoot",
      from: "",
      to: "",
      place: "",
    });
    if (ids.length) {
      await editAssets.mutateAsync({ ids, edit: { kind: "addToCollection", value: collection.id } });
    }
    await navigate({ to: "/collections/$collectionId", params: { collectionId: collection.id } });
    uiStore.actions.requestFocus("collection-name");
  };

  return (ids: number[] = []) => create(ids).catch(reported);
}
