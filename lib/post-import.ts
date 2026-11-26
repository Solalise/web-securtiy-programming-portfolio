import { legacyPosts, legacyPostInsert } from "@/lib/post-legacy";
type ImportStore = { updateOne(filter: { publicId: string }, update: { $setOnInsert: ReturnType<typeof legacyPostInsert> }, options: { upsert: true; runValidators: true; timestamps: false }): PromiseLike<{ upsertedCount?: number }> };
export async function importLegacyPosts(store: ImportStore, authorId: string) {
  if (!/^[a-f0-9]{24}$/i.test(authorId)) throw Error("Invalid administrator identity");
  let inserted = 0;
  for (const post of legacyPosts) {
    try {
      const result = await store.updateOne({ publicId: post.id }, { $setOnInsert: legacyPostInsert(post, authorId) }, { upsert: true, runValidators: true, timestamps: false });
      inserted += result.upsertedCount || 0;
    } catch (error) {
      // Another importer can win the unique-key race; do not retry as an update.
      if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) throw error;
    }
  }
  return { inserted, preserved: legacyPosts.length - inserted };
}
