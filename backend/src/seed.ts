import mongoose from "mongoose";
import { env } from "./config/env.js";
import {
  connect,
  indexes,
  Brand,
  Category,
  Product,
  Variant,
  Content,
  Setting,
  Movement,
} from "./models/index.js";
import { demoSettings, audit } from "./services/common.js";
if (env.NODE_ENV === "production")
  throw new Error("Demo seeding is disabled in production");
await connect(env.MONGODB_URI);
await indexes();
await mongoose.connection.transaction(async (session) => {
  const brand = await Brand.findOneAndUpdate(
    { slug: "chronolux-demo" },
    {
      $setOnInsert: {
        name: "ChronoLux Demo",
        slug: "chronolux-demo",
        description: "Illustrative demonstration brand",
        active: true,
      },
    },
    { upsert: true, new: true, session },
  );
  const categories: any = {};
  for (const name of ["Dress", "Everyday", "Sport"])
    categories[name] = await Category.findOneAndUpdate(
      { slug: name.toLowerCase() },
      {
        $setOnInsert: {
          name,
          slug: name.toLowerCase(),
          description: `Demo ${name.toLowerCase()} watches`,
          active: true,
        },
      },
      { upsert: true, new: true, session },
    );
  const fixtures = [
    [
      "The Meridian",
      "meridian",
      "Dress",
      "Automatic",
      "Leather",
      "Ivory",
      3850000,
    ],
    [
      "The Nocturne",
      "nocturne",
      "Dress",
      "Quartz",
      "Leather",
      "Midnight",
      2450000,
    ],
    ["The Atlas", "atlas", "Sport", "Automatic", "Steel", "Forest", 5250000],
    [
      "The Solstice",
      "solstice",
      "Everyday",
      "Quartz",
      "Steel",
      "Champagne",
      2950000,
    ],
    ["The Field", "field", "Everyday", "Automatic", "Canvas", "Ivory", 3250000],
    ["The Mariner", "mariner", "Sport", "Automatic", "Steel", "Ocean", 5650000],
  ];
  for (const [index, row] of fixtures.entries()) {
    const [title, slug, category, movement, strap, dial, price] = row;
    const p = await Product.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          title,
          slug,
          brandId: brand!._id,
          categoryIds: [categories[category]._id],
          description:
            "DEMO PRODUCT — A considered silhouette with clean proportions and a distinct dial. Specifications, prices and warranty are illustrative; this is not an offer for sale.",
          specs: {
            movement,
            caseSize: "40 mm",
            material: "Stainless steel",
            dial,
            strap,
            waterResistance: "Demo specification — unverified",
            gender: "Unisex",
          },
          warranty: "Demo product. Owner-approved warranty terms are pending.",
          images: [
            {
              url: `/watch-${index}.svg`,
              alt: `Illustration of ${title}, a demonstration watch`,
            },
            {
              url: `/watch-${index}.svg`,
              alt: `Dial illustration of ${title}`,
            },
          ],
          status: "ACTIVE",
          seo: {
            title: `${title} | ChronoLux Demo`,
            description: "Illustrative demo watch.",
          },
          featured: index < 3,
          popularity: 6 - index,
        },
      },
      { upsert: true, new: true, session },
    );
    for (const [variantIndex, size] of ["40 mm", "38 mm"].entries()) {
      const sku = `DEMO-${String(slug).toUpperCase()}-${variantIndex}`;
      const existing = await Variant.findOne({ sku }).session(session);
      if (!existing) {
        const [v] = await Variant.create(
          [
            {
              productId: p!._id,
              sku,
              attributes: { size, finish: String(dial) },
              price,
              currency: "PKR",
              onHand: variantIndex === 0 ? 8 : 3,
              reserved: 0,
              lowStockThreshold: 3,
              active: true,
            },
          ],
          { session },
        );
        await Movement.create(
          [
            {
              variantId: v._id,
              deltaOnHand: v.onHand,
              deltaReserved: 0,
              reason: "Initial clearly labeled demo stock",
              actorId: "seed",
            },
          ],
          { session },
        );
      }
    }
  }
  for (const slug of [
    "about",
    "contact",
    "faq",
    "privacy",
    "terms",
    "shipping",
    "warranty",
    "returns",
  ]) {
    const title = slug.charAt(0).toUpperCase() + slug.slice(1);
    await Content.updateOne(
      { slug },
      {
        $setOnInsert: {
          slug,
          title,
          body:
            slug === "about"
              ? "ChronoLux is a demonstration of a considered watch-shopping experience. Products, prices and imagery are illustrative. The store owner must supply verified brand and product details before launch."
              : `DRAFT — OWNER APPROVAL REQUIRED\n\nThis ${title.toLowerCase()} page is a placeholder. The store owner must supply and approve its text before accepting real orders. No legal, delivery, refund or warranty commitment is made by this demonstration.`,
          approved: false,
          version: 1,
        },
      },
      { upsert: true, session },
    );
  }
  await Setting.updateOne(
    { key: "store" },
    { $setOnInsert: { key: "store", value: demoSettings, version: 1 } },
    { upsert: true, session },
  );
  await audit("seed", "DEMO_SEEDED", "fixtures", session);
});
console.log(
  "Demo seed complete. Existing records preserved; no accounts or coupons seeded.",
);
await mongoose.disconnect();
