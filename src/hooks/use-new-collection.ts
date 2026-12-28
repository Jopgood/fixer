import { useEditAssets } from "@/lib/api/assets";
import { useSaveCollection } from "@/lib/api/collections";
import { reported } from "@/lib/query-client";

import { useOpenCollection } from "@/hooks/use-open-collection";

/** Make a collection, put `ids` in it, and open it with its name ready to type. */
export function useNewCollection() {
  const saveCollection = useSaveCollection();
  const editAssets = useEditAssets();
  const openCollection = useOpenCollection();

  const create = async (ids: number[]) => {
    const collection = await saveCollection.mutateAsync({
      id: "",
      name: "New collection",
      kind: "shoot",
      from: "",
      to: "",
    });
    if (ids.length) {
      await editAssets.mutateAsync({ ids, edit: { kind: "addToCollection", value: collection.id } });
    }
    await openCollection(collection.id);
  };

  return (ids: number[] = []) => create(ids).catch(reported);
}
