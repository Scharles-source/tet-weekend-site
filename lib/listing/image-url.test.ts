import assert from "node:assert/strict";
import { test } from "node:test";
import { flyerAllege, flyerStory } from "./image-url.ts";

const supa = "https://abc.supabase.co/storage/v1/object/public/flyers/a b.jpg";

test("passe un flyer Supabase par l'optimiseur", () => {
  assert.equal(flyerAllege(supa, 640), `/_next/image?url=${encodeURIComponent(supa)}&w=640&q=70`);
});

test("flyerStory : réécrit un flyer Supabase vers la transformation largeur 900", () => {
  assert.equal(
    flyerStory("https://abc.supabase.co/storage/v1/object/public/event-flyers/flyers/x.jpg"),
    "https://abc.supabase.co/storage/v1/render/image/public/event-flyers/flyers/x.jpg?width=900&resize=contain&quality=80",
  );
  assert.equal(flyerStory("https://exemple.com/x.jpg"), undefined);
  assert.equal(flyerStory("pas une url"), undefined);
  assert.equal(flyerStory(null), undefined);
});

test("laisse intacts les autres liens et les valeurs vides", () => {
  assert.equal(flyerAllege("https://exemple.com/x.jpg", 640), "https://exemple.com/x.jpg");
  assert.equal(flyerAllege("pas une url", 640), "pas une url");
  assert.equal(flyerAllege(null, 640), undefined);
});
