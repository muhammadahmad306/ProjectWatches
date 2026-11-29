import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  SlidersHorizontal,
  ShieldCheck,
  Package,
  Clock3,
  Plus,
  Minus,
  Check,
} from "lucide-react";
import { useGetQuery, useSendMutation } from "../services/api";
import {
  imageProps,
  Message,
  ProductCard,
  State,
  money,
} from "../components/ui";
export function Home() {
  const {
    data: products,
    error,
    isLoading,
  } = useGetQuery("/products?limit=4&sort=popularity");
  const { data: store } = useGetQuery("/store");
  const s = store?.data;
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">THE CHRONOLUX COLLECTION</p>
          <h1>{s?.heroTitle ?? "Time, considered."}</h1>
          <p>
            {s?.heroText ??
              "Quiet confidence. Lasting character. Discover watches for the moments that matter."}
          </p>
          <Link
            className="button light"
            to={`/shop${s?.featuredCategory && s.featuredCategory !== "all" ? `?category=${s.featuredCategory}` : ""}`}
          >
            Discover the collection
          </Link>
          <span className="hero-footnote">
            A different way to mark the everyday.
          </span>
        </div>
        <div className="hero-art">
          <div className="halo" />
          <img
            src="/watch-hero.svg"
            alt="Illustrated ivory-dial watch with brown leather strap, demo product"
            width="720"
            height="800"
            fetchPriority="high"
          />
          <span>
            THE MERIDIAN <small>AUTOMATIC · DEMO COLLECTION</small>
          </span>
        </div>
      </section>
      <section className="service-strip container">
        <div>
          <ShieldCheck />
          <span>
            Considered details
            <small>Explore specifications on every watch</small>
          </span>
        </div>
        <div>
          <Package />
          <span>
            Cash on delivery
            <small>Illustrative Pakistan delivery settings</small>
          </span>
        </div>
        <div>
          <Clock3 />
          <span>
            Here for the long run
            <small>Review draft warranty & care information</small>
          </span>
        </div>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CURATED, NEVER CROWDED</p>
            <h2>Find your rhythm.</h2>
          </div>
          <Link className="underlined" to="/shop">
            View all watches
          </Link>
        </div>
        <div className="collection-grid">
          {[
            ["Dress", "The occasion is yours.", "0"],
            ["Everyday", "Extraordinary in the ordinary.", "4"],
            ["Sport", "A little further.", "2"],
          ].map(([name, subtitle, image]) => (
            <Link
              key={name}
              to={`/collections/${name.toLowerCase()}`}
              className={`collection collection-${name.toLowerCase()}`}
            >
              <div>
                <span className="eyebrow">{name.toUpperCase()} WATCHES</span>
                <h3>{subtitle}</h3>
                <span className="underlined">Explore {name.toLowerCase()}</span>
              </div>
              <img
                src={`/watch-${image}.svg`}
                alt={`${name} demonstration watch illustration`}
                width="400"
                height="480"
                loading="lazy"
              />
            </Link>
          ))}
        </div>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE EDIT</p>
            <h2>Quietly remarkable.</h2>
          </div>
          <Link className="underlined" to="/shop?sort=popularity">
            Shop best sellers
          </Link>
        </div>
        <State error={error} loading={isLoading} />
        <div className="product-grid">
          {products?.data?.map((p: any) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
      <section className="story-band">
        <div className="story-art">
          <img
            src="/watch-1.svg"
            alt="Minimal illustration of the Nocturne demonstration watch"
            width="600"
            height="720"
            loading="lazy"
          />
        </div>
        <div className="story-copy">
          <p className="eyebrow">LESS NOISE. MORE MEANING.</p>
          <h2>
            A watch should feel
            <br />
            like your own.
          </h2>
          <p>
            Clean lines. Thoughtful proportions. A companion to the way you move
            through the world. Our demo collection explores a quieter approach
            to personal style.
          </p>
          <Link className="underlined" to="/about">
            The story behind ChronoLux
          </Link>
        </div>
      </section>
      <NewArrivals />
      <div className="container trust-note">
        {s?.trustText ??
          "Demonstration store · product specifications and service terms require owner approval."}
      </div>
    </>
  );
}
function NewArrivals() {
  const { data } = useGetQuery("/products?sort=newest&limit=4");
  const { data: store } = useGetQuery("/store");
  return (
    <section className="container section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">JUST ARRIVED</p>
          <h2>
            {store?.data?.newArrivalsTitle ?? "A new perspective on time"}
          </h2>
        </div>
        <Link className="underlined" to="/shop?sort=newest">
          Explore new arrivals
        </Link>
      </div>
      <div className="product-grid">
        {data?.data?.map((p: any) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
export function Shop() {
  const [params, setParams] = useSearchParams();
  const { slug } = useParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [filters, setFilters] = useState(false);
  const query = new URLSearchParams(params);
  if (slug) query.set("category", slug);
  const { data, error, isLoading } = useGetQuery(`/products?${query}`);
  const { data: brands } = useGetQuery("/brands");
  const { data: categories } = useGetQuery("/categories");
  const change = (key: string, value: string) => {
    setParams((prev) => {
      if (value) prev.set(key, value);
      else prev.delete(key);
      if (key !== "page") prev.delete("page");
      return prev;
    });
  };
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (search !== (params.get("q") ?? "")) change("q", search);
    }, 350);
    return () => clearTimeout(timeout);
  }, [search, params]);
  const select = (key: string, label: string, values: any[]) => (
    <label className="field" key={key}>
      <span>{label}</span>
      <select
        value={key === "category" && slug ? slug : (params.get(key) ?? "")}
        onChange={(e) => change(key, e.target.value)}
        disabled={key === "category" && !!slug}
      >
        <option value="">All {label.toLowerCase()}</option>
        {values.map((v) => (
          <option key={v.value ?? v.slug ?? v} value={v.value ?? v.slug ?? v}>
            {v.name ?? v.label ?? v}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="container section">
      <div className="page-intro">
        <p className="eyebrow">FIND YOUR EVERYDAY COMPANION</p>
        <h1>
          {slug
            ? `${slug.charAt(0).toUpperCase() + slug.slice(1)} watches`
            : "The collection"}
        </h1>
        <p>A considered selection. A world of possibility.</p>
      </div>
      <div className="shop-toolbar">
        <label className="search-field">
          <span className="sr-only">Search title, brand or model</span>
          <input
            type="search"
            placeholder="Search watches, brands or models"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="secondary filter-toggle"
          onClick={() => setFilters(!filters)}
          aria-expanded={filters}
        >
          <SlidersHorizontal size={18} /> Filters
        </button>
        <label className="sort">
          <span className="sr-only">Sort watches</span>
          <select
            value={params.get("sort") ?? "newest"}
            onChange={(e) => change("sort", e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="popularity">Most popular</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
      </div>
      <div className="shop-layout">
        <aside
          className={filters ? "filters visible" : "filters"}
          aria-label="Filter watches"
        >
          <div className="section-heading">
            <h2>Filters</h2>
            <button
              className="text-button"
              onClick={() => {
                setParams({});
                setSearch("");
              }}
            >
              Clear
            </button>
          </div>
          {select("category", "Categories", categories?.data ?? [])}
          {select("brand", "Brands", brands?.data ?? [])}
          {select("gender", "Gender", ["Unisex", "Men", "Women"])}
          {select("movement", "Movement", ["Automatic", "Quartz"])}
          {select("strap", "Strap", ["Leather", "Steel", "Canvas"])}
          <label className="field">
            <span>Min price (PKR)</span>
            <input
              type="number"
              min="0"
              value={Number(params.get("minPrice") ?? 0) / 100 || ""}
              onChange={(e) =>
                change(
                  "minPrice",
                  e.target.value ? String(Number(e.target.value) * 100) : "",
                )
              }
            />
          </label>
          <label className="field">
            <span>Max price (PKR)</span>
            <input
              type="number"
              min="0"
              value={Number(params.get("maxPrice") ?? 0) / 100 || ""}
              onChange={(e) =>
                change(
                  "maxPrice",
                  e.target.value ? String(Number(e.target.value) * 100) : "",
                )
              }
            />
          </label>
          <label className="check-field">
            <input
              type="checkbox"
              checked={params.get("inStock") === "true"}
              onChange={(e) =>
                change("inStock", e.target.checked ? "true" : "")
              }
            />{" "}
            In stock only
          </label>
          <p className="muted">
            All products and prices are demonstration fixtures.
          </p>
        </aside>
        <div>
          <p className="result-count">{data?.meta?.total ?? "…"} watches</p>
          <State
            loading={isLoading}
            error={error}
            empty={data?.data?.length === 0}
          />
          <div className="product-grid shop-products">
            {data?.data?.map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          {data?.meta?.total > data?.meta?.limit && (
            <div className="pagination">
              <button
                disabled={Number(params.get("page") ?? 1) <= 1}
                onClick={() =>
                  change("page", String(Number(params.get("page") ?? 1) - 1))
                }
              >
                Previous
              </button>
              <span>Page {params.get("page") ?? 1}</span>
              <button
                disabled={
                  Number(params.get("page") ?? 1) * data.meta.limit >=
                  data.meta.total
                }
                onClick={() =>
                  change("page", String(Number(params.get("page") ?? 1) + 1))
                }
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export function Product() {
  const { slug } = useParams();
  const { data, error, isLoading } = useGetQuery(`/products/${slug}`);
  const [variantId, setVariantId] = useState("");
  const [image, setImage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [send, { isLoading: saving, error: saveError }] = useSendMutation();
  const p = data?.data;
  const v = p?.variants.find((v: any) => v.id === variantId) ?? p?.variants[0];
  useEffect(() => {
    document.title = p ? `${p.title} | ChronoLux` : "ChronoLux";
  }, [p]);
  if (!p)
    return (
      <div className="container section">
        <State loading={isLoading} error={error} />
      </div>
    );
  return (
    <div className="container section">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/shop">Collection</Link>
        <span>/</span>
        <span>{p.title}</span>
      </nav>
      <div className="product-detail">
        <div>
          <button
            className={`gallery ${zoom ? "zoomed" : ""}`}
            aria-label={
              zoom ? "Zoom out of watch image" : "Zoom in on watch image"
            }
            aria-pressed={zoom}
            onClick={() => setZoom(!zoom)}
          >
            <img
              {...imageProps(
                p.images[image].url,
                "(max-width: 600px) 88vw, 50vw",
              )}
              alt={p.images[image].alt}
              width="600"
              height="720"
            />
          </button>
          <div className="thumbnails">
            {p.images.map((img: any, i: number) => (
              <button
                key={i}
                aria-label={`View image ${i + 1}`}
                aria-pressed={i === image}
                onClick={() => setImage(i)}
              >
                <img src={img.url} alt={img.alt} width="70" height="84" />
              </button>
            ))}
          </div>
        </div>
        <div className="product-copy">
          <p className="eyebrow">{p.brand} · DEMO COLLECTION</p>
          <h1>{p.title}</h1>
          <p className="price">{money(v?.price)}</p>
          <p>{p.description}</p>
          <label className="field">
            <span>Variant</span>
            <select
              value={v?.id}
              onChange={(e) => {
                setVariantId(e.target.value);
                setQuantity(1);
                setAdded(false);
              }}
            >
              {p.variants.map((variant: any) => (
                <option key={variant.id} value={variant.id}>
                  {Object.values(variant.attributes ?? {}).join(" / ")}
                  {variant.available === 0 ? " · Out of stock" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="stock">
            {v?.available > 0
              ? `${v.available} available`
              : "Currently unavailable"}
          </p>
          <div className="purchase-row">
            <div className="quantity">
              <button
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => setQuantity(quantity - 1)}
              >
                <Minus size={16} />
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                aria-label="Increase quantity"
                disabled={quantity >= Math.min(v?.available ?? 0, 20)}
                onClick={() => setQuantity(quantity + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              className="button"
              disabled={!v?.available || saving}
              onClick={async () => {
                try {
                  await send({
                    path: "/cart/items",
                    body: { variantId: v.id, quantity },
                  }).unwrap();
                  setAdded(true);
                } catch {
                  /* displayed below */
                }
              }}
            >
              {added ? (
                <>
                  <Check size={18} /> Added to bag
                </>
              ) : saving ? (
                "Adding…"
              ) : (
                "Add to bag"
              )}
            </button>
          </div>
          <Message error={saveError} />
          {added && (
            <Link className="underlined" to="/cart">
              View your bag
            </Link>
          )}
          <details open>
            <summary>Specifications</summary>
            <dl className="specs">
              {Object.entries(p.specs).map(([key, value]) => (
                <div key={key}>
                  <dt>{key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ))}
              <div>
                <dt>SKU</dt>
                <dd>{v?.sku}</dd>
              </div>
            </dl>
          </details>
          <details>
            <summary>Warranty & care</summary>
            <p>{p.warranty}</p>
            <Link to="/policies/warranty">Read draft warranty information</Link>
          </details>
          <details>
            <summary>Delivery & returns</summary>
            <p>Demo delivery and return terms require owner approval.</p>
            <Link to="/policies/shipping">Shipping information</Link> ·{" "}
            <Link to="/policies/returns">Returns information</Link>
          </details>
        </div>
      </div>
    </div>
  );
}
