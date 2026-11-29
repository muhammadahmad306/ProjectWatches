import { z } from "zod";
import { Brand, Category, Product, Variant } from "../models/index.js";
import { dto } from "./common.js";
import { ensure } from "../utils/errors.js";
export function pagination(query: any) {
  return z
    .object({
      page: z.coerce.number().int().min(1).max(100000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .parse({ page: query.page, limit: query.limit });
}
export async function catalog(query: any) {
  const { page, limit } = pagination(query);
  const filter: any = { status: "ACTIVE" };
  if (query.category && query.category !== "all") {
    const category = await Category.findOne({
      slug: query.category,
      active: true,
    });
    filter.categoryIds = category ? category._id : null;
  }
  if (query.brand) {
    const brand = await Brand.findOne({ slug: query.brand, active: true });
    filter.brandId = brand ? brand._id : null;
  }
  for (const key of ["gender", "movement", "strap"])
    if (query[key]) filter[`specs.${key}`] = query[key];
  if (query.featured === "true") filter.featured = true;
  if (query.q) {
    const q = String(query.q)
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const brands = await Brand.find({ name: { $regex: q, $options: "i" } });
    filter.$or = [
      { title: { $regex: q, $options: "i" } },
      { slug: { $regex: q, $options: "i" } },
      { brandId: { $in: brands.map((x) => x._id) } },
    ];
  }
  const pipeline: any[] = [
    { $match: filter },
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "productId",
        as: "variants",
      },
    },
    {
      $set: {
        variants: {
          $filter: {
            input: "$variants",
            as: "v",
            cond: { $eq: ["$$v.active", true] },
          },
        },
      },
    },
    {
      $set: {
        price: { $min: "$variants.price" },
        available: {
          $sum: {
            $map: {
              input: "$variants",
              as: "v",
              in: { $subtract: ["$$v.onHand", "$$v.reserved"] },
            },
          },
        },
      },
    },
  ];
  const price: any = {};
  if (query.minPrice) price.$gte = Number(query.minPrice);
  if (query.maxPrice) price.$lte = Number(query.maxPrice);
  if (Object.keys(price).length) pipeline.push({ $match: { price } });
  if (query.inStock === "true")
    pipeline.push({ $match: { available: { $gt: 0 } } });
  const sort: any = {
    price_asc: { price: 1, _id: 1 },
    price_desc: { price: -1, _id: 1 },
    newest: { createdAt: -1, _id: 1 },
    popularity: { popularity: -1, _id: 1 },
  };
  pipeline.push(
    { $sort: sort[query.sort] ?? sort.newest },
    {
      $facet: {
        data: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $lookup: {
              from: "brands",
              localField: "brandId",
              foreignField: "_id",
              as: "brands",
            },
          },
        ],
        count: [{ $count: "total" }],
      },
    },
  );
  const [result] = await Product.aggregate(pipeline);
  return {
    data: result.data.map((p: any) => ({
      ...dto(p),
      brand: p.brands?.[0]?.name,
      variants: dto(p.variants).map((v: any) => ({
        id: v.id,
        sku: v.sku,
        attributes: v.attributes,
        price: v.price,
        currency: v.currency,
        available: v.onHand - v.reserved,
      })),
    })),
    meta: { page, limit, total: result.count[0]?.total ?? 0 },
  };
}
export async function product(slug: string) {
  const p = await Product.findOne({ slug, status: "ACTIVE" });
  ensure(p, 404, "NOT_FOUND", "Watch not found");
  const variants = await Variant.find({ productId: p._id, active: true });
  const brand = await Brand.findById(p.brandId);
  return {
    ...dto(p),
    brand: brand?.name,
    variants: variants.map((v) => ({
      id: String(v._id),
      sku: v.sku,
      attributes: dto(v.attributes),
      price: v.price,
      currency: v.currency,
      available: v.onHand - v.reserved,
    })),
  };
}
