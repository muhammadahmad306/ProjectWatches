import { useEffect, useState } from "react";
import { NavLink, Outlet, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import {
  uploadMedia,
  request,
  useGetQuery,
  useSendMutation,
} from "../services/api";
import { Field, Message, State, money } from "../components/ui";
import { canTransition, statuses } from "@chronolux/shared";
const sections = [
  ["dashboard", "Overview", "reporting"],
  ["products", "Products", "catalog"],
  ["categories", "Categories", "catalog"],
  ["brands", "Brands", "catalog"],
  ["inventory", "Inventory", "inventory"],
  ["orders", "Orders", "fulfillment"],
  ["returns", "Returns", "fulfillment"],
  ["customers", "Customers", "customers"],
  ["coupons", "Coupons", "promotions"],
  ["reports", "Reports", "reporting"],
  ["content", "Content", "content"],
  ["messages", "Messages & requests", "content"],
  ["notifications", "Email jobs", "content"],
  ["settings", "Store settings", "settings"],
  ["privacy", "Privacy & retention", "settings"],
  ["staff", "Staff", "staff"],
  ["audit", "Audit log", "audit"],
];
export function AdminLayout() {
  const user = useSelector((s: RootState) => s.auth.user);
  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <p className="eyebrow">STORE STUDIO</p>
        <h1>ChronoLux</h1>
        <nav aria-label="Store administration">
          {sections
            .filter(
              (s) => user.role === "ADMIN" || user.permissions.includes(s[2]),
            )
            .map(([slug, label]) => (
              <NavLink
                key={slug}
                to={slug === "dashboard" ? "/admin" : `/admin/${slug}`}
                end
              >
                {label}
              </NavLink>
            ))}
        </nav>
      </aside>
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}
const specKeys = [
  "movement",
  "caseSize",
  "material",
  "dial",
  "strap",
  "waterResistance",
  "gender",
];
const sampleProduct = {
  title: "",
  slug: "",
  brandId: "",
  categoryIds: [],
  description: "",
  specs: {
    movement: "Quartz",
    caseSize: "40 mm",
    material: "Steel",
    dial: "Ivory",
    strap: "Leather",
    waterResistance: "Unverified",
    gender: "Unisex",
  },
  warranty: "Draft warranty: owner approval required.",
  images: [{ url: "/watch-0.svg", alt: "Demonstration watch illustration" }],
  status: "DRAFT",
  seo: { title: "", description: "" },
  featured: false,
  popularity: 0,
};
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
const monthAgo = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
};
export function AdminPage() {
  const { section = "dashboard" } = useParams();
  const current = sections.find((s) => s[0] === section);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [selected, setSelected] = useState<any>();
  const [variantProduct, setVariantProduct] = useState<string>();
  const [failure, setFailure] = useState<any>();
  const [success, setSuccess] = useState("");
  useEffect(() => {
    setSelected(undefined);
    setVariantProduct(undefined);
    setPage(1);
    setFailure(undefined);
    setSuccess("");
  }, [section]);
  const [send, { isLoading: busy }] = useSendMutation();
  const user = useSelector((s: RootState) => s.auth.user);
  const allowed =
    !!current &&
    (user.role === "ADMIN" || user.permissions.includes(current[2]));
  const reporting = ["dashboard", "reports"].includes(section);
  const path = reporting
    ? `/admin/reports/sales?from=${from}&to=${to}`
    : `/admin/${section}?page=${page}${section === "orders" ? `&q=${encodeURIComponent(search)}${status ? `&status=${status}` : ""}` : ""}`;
  const { data, error, isLoading } = useGetQuery(path, { skip: !allowed });
  const { data: brands } = useGetQuery("/admin/brands?limit=100", {
    skip: !allowed || section !== "products",
  });
  const { data: categories } = useGetQuery("/admin/categories?limit=100", {
    skip: !allowed || section !== "products",
  });
  async function mutate(path: string, body?: any, method = "POST") {
    setFailure(null);
    setSuccess("");
    try {
      const result = await send({ path, body, method }).unwrap();
      setSuccess("Change saved.");
      return result.data;
    } catch (err) {
      setFailure(err);
      throw err;
    }
  }
  if (!current)
    return (
      <>
        <h1>Page not found</h1>
        <p>Select a store section.</p>
      </>
    );
  if (!allowed)
    return (
      <>
        <h1>Access restricted</h1>
        <p>Your staff role does not include {current[2]} permission.</p>
      </>
    );
  const rows = data?.data;
  const newEntity = () => {
    setVariantProduct(undefined);
    setSelected(
      section === "products"
        ? sampleProduct
        : section === "coupons"
          ? {
              code: "",
              type: "PERCENT",
              value: 10,
              minSubtotal: 0,
              maxDiscount: 100000,
              maxUses: 100,
              perCustomerLimit: 1,
              eligibility: [],
              start: new Date().toISOString(),
              end: new Date(Date.now() + 30 * 86400000).toISOString(),
              active: true,
            }
          : { name: "", slug: "", description: "", active: true },
    );
  };
  return (
    <div key={section}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">STORE ADMINISTRATION</p>
          <h1>{current[1]}</h1>
        </div>
        {["products", "categories", "brands", "coupons"].includes(section) && (
          <button onClick={newEntity}>
            Create{" "}
            {section === "categories" ? "category" : section.slice(0, -1)}
          </button>
        )}
      </div>
      <Message error={failure} success={success} />
      {reporting && (
        <>
          <form className="report-filters" onSubmit={(e) => e.preventDefault()}>
            <Field label="From (Asia/Karachi)">
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                required
              />
            </Field>
            <Field label="To (inclusive)">
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                required
              />
            </Field>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                try {
                  const result = await request(
                    `/admin/reports/sales?from=${from}&to=${to}`,
                  );
                  const report = result.data;
                  const csv =
                    "metric,minor_units_or_count\n" +
                    [
                      "orderCount",
                      "grossOrderValue",
                      "pendingCOD",
                      "averageOrderValue",
                      "collectedRevenue",
                    ]
                      .map((k) => `${k},${report[k]}`)
                      .join("\n");
                  download(csv);
                } catch (err) {
                  setFailure(err);
                }
              }}
            >
              Export CSV
            </button>
          </form>
          <State loading={isLoading} error={error} />
          {rows && (
            <>
              <div className="metric-grid">
                {[
                  ["Collected revenue", money(rows.collectedRevenue)],
                  ["Pending COD", money(rows.pendingCOD)],
                  ["Orders", rows.orderCount],
                  ["Gross order value", money(rows.grossOrderValue)],
                  ["Average order value", money(rows.averageOrderValue)],
                ].map(([label, value]) => (
                  <article className="panel" key={label}>
                    <p>{label}</p>
                    <strong>{value}</strong>
                  </article>
                ))}
              </div>
              <p className="muted">
                {rows.revenueBasis} Unpaid COD is excluded from collected
                revenue. Amounts use PKR.
              </p>
              <h2>Top products</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Watch</th>
                      <th>Units</th>
                      <th>Gross merchandise value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.topProducts.map((p: any) => (
                      <tr key={p.id}>
                        <td>{p.title}</td>
                        <td>{p.quantity}</td>
                        <td>{money(p.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h2>Low stock</h2>
              {rows.lowStock.map((v: any) => (
                <p key={v.id}>
                  {v.sku} · {v.onHand - v.reserved} available / {v.reserved}{" "}
                  reserved
                </p>
              ))}
              {rows.lowStock.length === 0 && <p>No low-stock variants.</p>}
            </>
          )}
        </>
      )}
      {section === "orders" && (
        <form className="report-filters" onSubmit={(e) => e.preventDefault()}>
          <Field label="Search order number">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Status">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </form>
      )}
      {section === "privacy" && rows && (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void mutate(
              "/admin/privacy",
              {
                retentionDays: Number(f.get("retentionDays")),
                approved: f.has("approved"),
              },
              "PATCH",
            ).catch(() => {});
          }}
        >
          <h2>Owner-approved retention policy</h2>
          <p>
            No retention period is assumed. Obtain the approved policy before
            configuring this workflow. Accounts with active orders, unsettled
            collections or open returns cannot be anonymized.
          </p>
          <Field
            label="Approved retention period in days"
            name="retentionDays"
            type="number"
            min="0"
            max="36500"
            defaultValue={rows.retentionDays ?? ""}
          />
          <label className="check-field">
            <input
              name="approved"
              type="checkbox"
              defaultChecked={rows.approved}
            />{" "}
            Owner has approved this period and the anonymization workflow
          </label>
          <button disabled={busy}>Save retention policy</button>
        </form>
      )}
      {!reporting && (
        <>
          <State loading={isLoading} error={error} />
          {section === "settings" && rows ? (
            <Editor
              key={`settings-${rows.brand}`}
              section="settings"
              value={rows}
              busy={busy}
              onCancel={() => {}}
              onSave={async (value: any) => {
                await mutate("/admin/settings", value, "PATCH");
              }}
            />
          ) : (
            Array.isArray(rows) && (
              <>
                {rows.length === 0 && <p className="notice">No records yet.</p>}
                <div className="admin-records">
                  {rows.map((r: any) => (
                    <article className="panel admin-record" key={r.id}>
                      <div>
                        <h2>
                          {r.title ??
                            r.name ??
                            r.orderNumber ??
                            r.code ??
                            r.sku ??
                            r.action ??
                            r.eventKey ??
                            r.email ??
                            r.id}
                        </h2>
                        {section === "products" && (
                          <>
                            <p>
                              {r.status} · {r.slug}
                            </p>
                            <p className="muted">
                              {r.description.slice(0, 160)}
                            </p>
                          </>
                        )}
                        {["brands", "categories"].includes(section) && (
                          <p>
                            {r.slug} · {r.active ? "Active" : "Inactive"}
                          </p>
                        )}
                        {section === "inventory" && (
                          <p>
                            {r.onHand - r.reserved} available · {r.reserved}{" "}
                            reserved · {r.onHand} on hand · {money(r.price)}
                          </p>
                        )}
                        {section === "orders" && (
                          <>
                            <p className="order-status">
                              {r.fulfillmentStatus} · {r.paymentStatus} ·{" "}
                              {money(r.total)}
                            </p>
                            <p>
                              {r.items
                                .map((i: any) => `${i.title} × ${i.quantity}`)
                                .join(", ")}
                            </p>
                            <p>
                              {r.address.recipient} · {r.address.line1},{" "}
                              {r.address.city} · {r.address.phone}
                            </p>
                            {r.tracking && <p>Tracking: {r.tracking}</p>}
                          </>
                        )}
                        {section === "returns" && (
                          <p>
                            {r.status} · {r.reason} · Order {r.orderId}
                          </p>
                        )}
                        {section === "coupons" && (
                          <p>
                            {r.type === "PERCENT"
                              ? `${r.value}%`
                              : money(r.value)}{" "}
                            · {r.used}/{r.maxUses} uses ·{" "}
                            {r.active ? "Active" : "Inactive"}
                          </p>
                        )}
                        {section === "content" && (
                          <p>
                            {r.approved ? "Approved" : "Draft"} · version{" "}
                            {r.version}
                          </p>
                        )}
                        {["customers", "staff"].includes(section) && (
                          <p>
                            {r.email} · {r.role} · {r.status}
                          </p>
                        )}
                        {section === "audit" && (
                          <>
                            <p>
                              {r.action} · {r.entity}
                            </p>
                            <p className="muted">
                              Actor {r.actor} ·{" "}
                              {new Date(r.timestamp).toLocaleString("en-PK", {
                                timeZone: "Asia/Karachi",
                              })}
                            </p>
                            {r.metadata && (
                              <pre>{JSON.stringify(r.metadata, null, 2)}</pre>
                            )}
                          </>
                        )}
                        {section === "notifications" && (
                          <p>
                            {r.type} · {r.state} · Attempts {r.retryCount} ·{" "}
                            {r.lastError ?? "No recorded error"}
                          </p>
                        )}
                        {section === "messages" && (
                          <>
                            <p>
                              {r.type} · {r.state}
                            </p>
                            <pre>{JSON.stringify(r.payload, null, 2)}</pre>
                          </>
                        )}
                      </div>
                      <div className="record-actions">
                        {section === "messages" &&
                          r.type === "PRIVACY" &&
                          r.state === "REVIEW_REQUIRED" &&
                          user.role === "ADMIN" && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void mutate(
                                  `/admin/customers/${r.payload.userId}/anonymize`,
                                  { confirm: true },
                                ).catch(() => {});
                              }}
                            >
                              <p>
                                Permanent anonymization preserves financial
                                totals. Approved retention and settled orders
                                are required.
                              </p>
                              <label className="check-field">
                                <input required type="checkbox" /> I reviewed
                                this request and retention holds
                              </label>
                              <button disabled={busy}>
                                Anonymize customer data
                              </button>
                            </form>
                          )}
                        {[
                          "products",
                          "brands",
                          "categories",
                          "coupons",
                          "content",
                          "inventory",
                          "staff",
                        ].includes(section) && (
                          <button
                            className="secondary"
                            onClick={() => {
                              setVariantProduct(undefined);
                              setSelected(r);
                            }}
                          >
                            Edit {section === "inventory" ? "variant" : ""}
                          </button>
                        )}
                        {section === "products" && (
                          <>
                            <button
                              className="secondary"
                              onClick={() => {
                                setVariantProduct(r.id);
                                setSelected({
                                  sku: "",
                                  attributes: {
                                    size: "40 mm",
                                    finish: "Ivory",
                                  },
                                  price: 100000,
                                  currency: "PKR",
                                  lowStockThreshold: 3,
                                  active: true,
                                });
                              }}
                            >
                              Add variant
                            </button>
                            <button
                              className="text-button"
                              onClick={() => {
                                void mutate(
                                  `/admin/products/${r.id}`,
                                  undefined,
                                  "DELETE",
                                ).catch(() => {});
                              }}
                            >
                              Archive
                            </button>
                          </>
                        )}
                        {section === "inventory" && (
                          <StockForm
                            record={r}
                            onSubmit={(value: any) =>
                              mutate(
                                `/admin/inventory/${r.id}/adjustments`,
                                value,
                              )
                            }
                          />
                        )}{" "}
                        {section === "orders" && (
                          <>
                            <StatusForm
                              order={r}
                              busy={busy}
                              onSubmit={(value: any) =>
                                mutate(
                                  `/admin/orders/${r.id}/status`,
                                  value,
                                  "PATCH",
                                )
                              }
                            />
                            {r.fulfillmentStatus === "DELIVERED" &&
                              r.paymentStatus === "UNPAID" && (
                                <button
                                  disabled={busy}
                                  onClick={() => {
                                    void mutate(
                                      `/admin/orders/${r.id}/collection`,
                                    ).catch(() => {});
                                  }}
                                >
                                  Confirm COD collected
                                </button>
                              )}
                          </>
                        )}
                        {section === "returns" && (
                          <ReturnForm
                            record={r}
                            onSubmit={(value: any) =>
                              mutate(`/admin/returns/${r.id}`, value, "PATCH")
                            }
                          />
                        )}{" "}
                        {section === "customers" && (
                          <>
                            <button
                              className="secondary"
                              onClick={() => {
                                void mutate(
                                  `/admin/customers/${r.id}/status`,
                                  {
                                    status:
                                      r.status === "ACTIVE"
                                        ? "DISABLED"
                                        : "ACTIVE",
                                  },
                                  "PATCH",
                                ).catch(() => {});
                              }}
                            >
                              {r.status === "ACTIVE" ? "Disable" : "Enable"}{" "}
                              account
                            </button>
                            {user.role === "ADMIN" && (
                              <button
                                className="secondary"
                                onClick={() => setSelected(r)}
                              >
                                Assign staff role
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                {data?.meta?.total > data?.meta?.limit && (
                  <div className="pagination">
                    <button
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous
                    </button>
                    <span>Page {page}</span>
                    <button
                      disabled={page * data.meta.limit >= data.meta.total}
                      onClick={() => setPage(page + 1)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )
          )}
        </>
      )}
      {selected && (
        <Editor
          key={`${section}-${selected.id ?? "new"}-${variantProduct ?? ""}`}
          section={
            variantProduct
              ? "variant"
              : section === "customers"
                ? "staff"
                : section
          }
          value={selected}
          brands={brands?.data}
          categories={categories?.data}
          busy={busy}
          onCancel={() => {
            setSelected(undefined);
            setVariantProduct(undefined);
          }}
          onSave={async (value: any) => {
            const path = variantProduct
              ? `/admin/products/${variantProduct}/variants`
              : section === "inventory"
                ? `/admin/variants/${selected.id}`
                : section === "content"
                  ? `/admin/content/${selected.slug}`
                  : section === "customers"
                    ? `/admin/staff/${selected.id}`
                    : `/admin/${section}${selected.id ? `/${selected.id}` : ""}`;
            await mutate(path, value, selected.id ? "PATCH" : "POST");
            setSelected(undefined);
            setVariantProduct(undefined);
          }}
        />
      )}
    </div>
  );
}
function download(csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "chronolux-sales.csv";
  a.click();
  URL.revokeObjectURL(url);
}
function StockForm({ record, onSubmit }: any) {
  return (
    <details>
      <summary>Adjust stock</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void onSubmit({
            delta: Number(f.get("delta")),
            reason: f.get("reason"),
          }).catch(() => {});
        }}
      >
        <Field
          label="Change in units (+ / −)"
          name="delta"
          type="number"
          step="1"
        />
        <Field label="Adjustment reason" name="reason" minLength={5} />
        <p className="muted">
          Reserved units cannot be removed. SKU {record.sku}
        </p>
        <button>Apply adjustment</button>
      </form>
    </details>
  );
}
function StatusForm({ order, onSubmit, busy }: any) {
  const next = statuses.filter((to) =>
    canTransition(order.fulfillmentStatus, to),
  );
  if (!next.length) return null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void onSubmit({
          status: f.get("status"),
          tracking: f.get("tracking") || undefined,
        }).catch(() => {});
      }}
    >
      <Field label="Next fulfillment status">
        <select
          name="status"
          key={order.fulfillmentStatus}
          required
          defaultValue=""
        >
          <option value="" disabled>
            Select a status
          </option>
          {next.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field
        label="Tracking reference (required to ship)"
        name="tracking"
        required={false}
        defaultValue={order.tracking}
      />
      <button disabled={busy}>Update fulfillment</button>
    </form>
  );
}
function ReturnForm({ record, onSubmit }: any) {
  const next: Record<string, string[]> = {
    REQUESTED: ["APPROVED", "REJECTED"],
    APPROVED: ["RECEIVED"],
    RECEIVED: ["RESOLVED"],
  };
  if (!next[record.status]) return null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void onSubmit({
          status: f.get("status"),
          resolution: f.get("resolution"),
          inspected: f.get("inspected") === "on",
          refundAmount: Math.round(Number(f.get("refundAmount") || 0) * 100),
          refundReference: f.get("refundReference") || undefined,
        }).catch(() => {});
      }}
    >
      <Field label="Next return status">
        <select name="status">
          {next[record.status].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Resolution / staff note" name="resolution" minLength={5} />
      {record.status === "APPROVED" && (
        <label className="check-field">
          <input name="inspected" type="checkbox" required /> Inspected and
          suitable for restock
        </label>
      )}
      {record.status === "RECEIVED" && (
        <>
          <Field
            label="Manual refund (PKR)"
            name="refundAmount"
            type="number"
            min="0"
            step="0.01"
            defaultValue="0"
          />
          <Field
            label="Refund reference"
            name="refundReference"
            required={false}
          />
        </>
      )}
      <button>Update return</button>
    </form>
  );
}
function Editor({
  section,
  value,
  brands = [],
  categories = [],
  onSave,
  onCancel,
  busy,
}: any) {
  const [error, setError] = useState<any>();
  const text = (
    name: string,
    label: string,
    def?: any,
    type = "text",
    required = true,
  ) => (
    <Field
      key={name}
      label={label}
      name={name}
      type={type}
      defaultValue={def ?? value[name] ?? ""}
      required={required}
    />
  );
  const area = (name: string, label: string, def?: any) => (
    <Field key={name} label={label}>
      <textarea name={name} required defaultValue={def ?? value[name] ?? ""} />
    </Field>
  );
  const select = (name: string, label: string, options: any[], def?: any) => (
    <Field key={name} label={label}>
      <select name={name} required defaultValue={def ?? value[name] ?? ""}>
        {options.map((o) => (
          <option key={o.id ?? o} value={o.id ?? o}>
            {o.name ?? o}
          </option>
        ))}
      </select>
    </Field>
  );
  const check = (name: string, label: string, def?: boolean) => (
    <label className="check-field" key={name}>
      <input name={name} type="checkbox" defaultChecked={def ?? value[name]} />
      {label}
    </label>
  );
  return (
    <section className="panel editor" aria-label={`Edit ${section}`}>
      <h2>
        {value.id ? "Edit" : "Create / configure"} {section}
      </h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const raw = Object.fromEntries(f);
          let data: any;
          try {
            if (section === "products")
              data = {
                title: raw.title,
                slug: raw.slug,
                brandId: raw.brandId,
                categoryIds: f.getAll("categoryIds"),
                description: raw.description,
                specs: Object.fromEntries(
                  specKeys.map((k) => [k, raw[`spec-${k}`]]),
                ),
                warranty: raw.warranty,
                images: String(raw.images)
                  .split("\n")
                  .filter(Boolean)
                  .map((line) => {
                    const [url, ...alt] = line.split("|");
                    return { url: url.trim(), alt: alt.join("|").trim() };
                  }),
                status: raw.status,
                seo: { title: raw.seoTitle, description: raw.seoDescription },
                featured: f.has("featured"),
                popularity: Number(raw.popularity),
              };
            else if (["variant", "inventory"].includes(section))
              data = {
                sku: raw.sku,
                attributes: { size: raw.size, finish: raw.finish },
                price: Math.round(Number(raw.price) * 100),
                currency: "PKR",
                lowStockThreshold: Number(raw.lowStockThreshold),
                active: f.has("active"),
              };
            else if (["brands", "categories"].includes(section))
              data = {
                name: raw.name,
                slug: raw.slug,
                description: raw.description,
                active: f.has("active"),
              };
            else if (section === "coupons")
              data = {
                code: raw.code,
                type: raw.type,
                value:
                  raw.type === "PERCENT"
                    ? Number(raw.value)
                    : Math.round(Number(raw.value) * 100),
                minSubtotal: Math.round(Number(raw.minSubtotal) * 100),
                maxDiscount: Math.round(Number(raw.maxDiscount) * 100),
                maxUses: Number(raw.maxUses),
                perCustomerLimit: Number(raw.perCustomerLimit),
                eligibility: String(raw.eligibility ?? "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                start: new Date(String(raw.start)).toISOString(),
                end: new Date(String(raw.end)).toISOString(),
                active: f.has("active"),
              };
            else if (section === "content")
              data = {
                title: raw.title,
                body: raw.body,
                approved: f.has("approved"),
              };
            else if (section === "staff")
              data = {
                role: raw.role,
                status: raw.status,
                permissions: f.getAll("permissions"),
              };
            else if (section === "settings")
              data = {
                ...raw,
                shipping: Math.round(Number(raw.shipping) * 100),
                taxBps: Number(raw.taxBps),
                policyApproved: f.has("policyApproved"),
              };
            await onSave(data);
          } catch (err: any) {
            setError(err.message ?? "Check the form fields.");
          }
        }}
      >
        {section === "products" && (
          <>
            {text("title", "Product title")}
            {text("slug", "URL slug")}
            {select("brandId", "Brand", brands)}
            <Field label="Categories (Ctrl/Cmd to select multiple)">
              <select
                name="categoryIds"
                multiple
                required
                defaultValue={value.categoryIds}
              >
                {categories.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {area("description", "Product description")}
            {specKeys.map((k) =>
              k === "gender"
                ? select(
                    "spec-gender",
                    "Gender",
                    ["Unisex", "Men", "Women"],
                    value.specs.gender,
                  )
                : text(`spec-${k}`, k, value.specs[k]),
            )}
            {area("warranty", "Warranty information")}
            {area(
              "images",
              "Images: one HTTPS URL | accessible alt text per line",
              value.images.map((i: any) => `${i.url} | ${i.alt}`).join("\n"),
            )}
            <Field label="Upload product image (JPEG, PNG, WebP; max 5 MB)">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const file = e.currentTarget.files?.[0],
                    form = e.currentTarget.form;
                  if (!file) return;
                  try {
                    const result = await uploadMedia(file);
                    const field = form?.elements.namedItem(
                      "images",
                    ) as HTMLTextAreaElement;
                    field.value += `\n${result.url} | Product image — add a descriptive alt text`;
                    setError(undefined);
                  } catch (err) {
                    setError(err);
                  }
                }}
              />
            </Field>
            {select("status", "Publishing status", [
              "DRAFT",
              "ACTIVE",
              "ARCHIVED",
            ])}
            {text("seoTitle", "SEO title", value.seo?.title, "text", false)}
            {text(
              "seoDescription",
              "SEO description",
              value.seo?.description,
              "text",
              false,
            )}
            {check("featured", "Feature on homepage")}
            {text(
              "popularity",
              "Merchandising popularity rank",
              value.popularity,
              "number",
            )}
          </>
        )}
        {["variant", "inventory"].includes(section) && (
          <>
            {text("sku", "Unique SKU")}
            {text("size", "Size", value.attributes?.size)}
            {text("finish", "Finish", value.attributes?.finish)}
            {text("price", "Price (PKR)", value.price / 100, "number")}
            {text(
              "lowStockThreshold",
              "Low stock threshold",
              value.lowStockThreshold,
              "number",
            )}
            {check("active", "Active variant")}
            <p className="muted">
              Set stock through Inventory adjustments after creating a variant.
            </p>
          </>
        )}
        {["brands", "categories"].includes(section) && (
          <>
            {text("name", "Name")}
            {text("slug", "URL slug")}
            {area("description", "Description")}
            {check("active", "Active")}
          </>
        )}
        {section === "coupons" && (
          <>
            {text("code", "Coupon code")}
            {select("type", "Discount type", ["PERCENT", "FIXED"])}
            {text(
              "value",
              "Value (% or PKR for fixed)",
              value.type === "PERCENT" ? value.value : value.value / 100,
              "number",
            )}
            {text(
              "minSubtotal",
              "Minimum subtotal (PKR)",
              value.minSubtotal / 100,
              "number",
            )}
            {text(
              "maxDiscount",
              "Maximum discount (PKR)",
              value.maxDiscount / 100,
              "number",
            )}
            {text("maxUses", "Total usage limit", value.maxUses, "number")}
            {text(
              "perCustomerLimit",
              "Per-customer limit",
              value.perCustomerLimit,
              "number",
            )}
            {text(
              "eligibility",
              "Eligible product IDs, comma separated (empty = all)",
              value.eligibility?.join(", "),
              "text",
              false,
            )}
            {text(
              "start",
              "Starts (your local time)",
              localDate(value.start),
              "datetime-local",
            )}
            {text(
              "end",
              "Ends (your local time)",
              localDate(value.end),
              "datetime-local",
            )}
            {check("active", "Active")}
          </>
        )}
        {section === "content" && (
          <>
            {text("title", "Page title")}
            {area("body", "Page text (plain text)")}
            {check("approved", "Owner has approved this content")}
          </>
        )}
        {section === "settings" && (
          <>
            {text("brand", "Store brand")}
            {text(
              "shipping",
              "Standard shipping (PKR)",
              value.shipping / 100,
              "number",
            )}
            {text(
              "taxBps",
              "Tax basis points (100 = 1%)",
              value.taxBps,
              "number",
            )}
            {area("deliveryDescription", "Delivery information")}
            {area("trustText", "Trust information")}
            {text("heroTitle", "Homepage heading")}
            {area("heroText", "Homepage introduction")}
            {text("featuredCategory", "Hero collection slug, or all")}
            {text("newArrivalsTitle", "New arrivals heading")}
            {check(
              "policyApproved",
              "Owner has approved store pricing and policies",
            )}
          </>
        )}
        {section === "staff" && (
          <>
            {select("role", "Role", ["CUSTOMER", "STAFF", "ADMIN"])}
            {select("status", "Account status", ["ACTIVE", "DISABLED"])}
            <fieldset>
              <legend>Staff permissions</legend>
              {[
                "catalog",
                "inventory",
                "fulfillment",
                "promotions",
                "reporting",
                "customers",
                "content",
                "settings",
                "audit",
              ].map((p) => (
                <label className="check-field" key={p}>
                  <input
                    type="checkbox"
                    name="permissions"
                    value={p}
                    defaultChecked={value.permissions?.includes(p)}
                  />
                  {p}
                </label>
              ))}
            </fieldset>
          </>
        )}
        <Message error={error} />
        <div className="button-row">
          <button disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          {section !== "settings" && (
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
function localDate(value: string) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
