import { useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { CheckCircle2, LockKeyhole, Trash2 } from "lucide-react";
import type { RootState } from "../app/store";
import { request, useGetQuery, useSendMutation } from "../services/api";
import { Field, Message, State, money } from "../components/ui";
export function AddressFields({ value = {} }: { value?: any }) {
  return (
    <div className="form-grid">
      <Field
        label="Recipient name"
        name="recipient"
        defaultValue={value.recipient}
        autoComplete="shipping name"
      />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        defaultValue={value.phone}
        autoComplete="shipping tel"
      />
      <Field
        label="Address line 1"
        name="line1"
        defaultValue={value.line1}
        autoComplete="shipping address-line1"
      />
      <Field
        label="Address line 2 (optional)"
        name="line2"
        required={false}
        defaultValue={value.line2}
        autoComplete="shipping address-line2"
      />
      <Field
        label="City"
        name="city"
        defaultValue={value.city}
        autoComplete="shipping address-level2"
      />
      <Field
        label="Region (optional)"
        name="region"
        required={false}
        defaultValue={value.region}
        autoComplete="shipping address-level1"
      />
      <Field
        label="Postal code (optional)"
        name="postalCode"
        required={false}
        defaultValue={value.postalCode}
        autoComplete="shipping postal-code"
      />
      <Field label="Country">
        <select name="country" defaultValue="PK">
          <option value="PK">Pakistan</option>
        </select>
      </Field>
    </div>
  );
}
export const addressFrom = (f: FormData) =>
  Object.fromEntries(
    [
      "recipient",
      "phone",
      "line1",
      "line2",
      "city",
      "region",
      "postalCode",
      "country",
    ].map((k) => [k, String(f.get(k) ?? "")]),
  );
function Summary({ q, subtotal }: { q?: any; subtotal?: number }) {
  return (
    <dl className="totals">
      <div>
        <dt>Subtotal</dt>
        <dd>{money(q?.subtotal ?? subtotal ?? 0)}</dd>
      </div>
      <div>
        <dt>Discount</dt>
        <dd>{q ? money(q.discount) : "Calculated at checkout"}</dd>
      </div>
      <div>
        <dt>Shipping</dt>
        <dd>{q ? money(q.shipping) : "Calculated at checkout"}</dd>
      </div>
      <div>
        <dt>Tax</dt>
        <dd>{q ? money(q.tax) : "Calculated at checkout"}</dd>
      </div>
      <div className="total">
        <dt>Total</dt>
        <dd>{q ? money(q.total) : "Review at checkout"}</dd>
      </div>
    </dl>
  );
}
export function Cart() {
  const { data, isLoading, error } = useGetQuery("/cart");
  const [send, { error: saveError }] = useSendMutation();
  const items = data?.data?.items;
  return (
    <div className="container section">
      <div className="page-intro">
        <p className="eyebrow">GOOD CHOICES TAKE TIME</p>
        <h1>Your bag</h1>
      </div>
      <State loading={isLoading} error={error} empty={items?.length === 0} />
      {items?.length > 0 && (
        <div className="checkout-layout">
          <div className="cart-items">
            {items.map((i: any) => (
              <article className="cart-line" key={i.variantId}>
                {i.image && (
                  <img
                    src={i.image.url}
                    alt={i.image.alt}
                    width="120"
                    height="144"
                  />
                )}
                <div>
                  <Link to={`/products/${i.slug}`}>
                    <h2>{i.title}</h2>
                  </Link>
                  <p>{Object.values(i.attributes ?? {}).join(" / ")}</p>
                  <p>{money(i.price)}</p>
                  {i.quantity > i.available && (
                    <p className="error-text">
                      Only {i.available} available. Update your bag.
                    </p>
                  )}
                  <label className="quantity-label">
                    Quantity{" "}
                    <input
                      aria-label={`${i.title} quantity`}
                      type="number"
                      min="1"
                      max="20"
                      value={i.quantity}
                      onChange={(e) => {
                        const quantity = Number(e.target.value);
                        if (quantity >= 1 && quantity <= 20)
                          void send({
                            path: `/cart/items/${i.variantId}`,
                            method: "PATCH",
                            body: { quantity },
                          });
                      }}
                    />
                  </label>
                </div>
                <div className="cart-line-end">
                  <strong>{money(i.price * i.quantity)}</strong>
                  <button
                    className="icon"
                    aria-label={`Remove ${i.title}`}
                    onClick={() =>
                      send({
                        path: `/cart/items/${i.variantId}`,
                        method: "DELETE",
                      })
                    }
                  >
                    <Trash2 size={19} />
                  </button>
                </div>
              </article>
            ))}
            <Message error={saveError} />
            <Link className="underlined" to="/shop">
              Continue exploring
            </Link>
          </div>
          <aside className="order-summary">
            <h2>A considered choice.</h2>
            <Summary
              subtotal={items.reduce(
                (s: number, i: any) => s + i.quantity * i.price,
                0,
              )}
            />
            <Link className="button" to="/checkout">
              Continue to checkout
            </Link>
            <p className="muted">
              Server checks current prices and availability at checkout.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
export function Checkout() {
  const { data, isLoading, error } = useGetQuery("/cart");
  const user = useSelector((s: RootState) => s.auth.user);
  const { data: addresses } = useGetQuery("/me/addresses", { skip: !user });
  const [address, setAddress] = useState<any>({});
  const [quote, setQuote] = useState<any>();
  const [payload, setPayload] = useState<any>();
  const [failure, setFailure] = useState<any>();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const key = useRef(crypto.randomUUID());
  const items = data?.data?.items;
  async function review(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    const form = new FormData(e.currentTarget);
    const input = {
      items: items.map((i: any) => ({
        variantId: i.variantId,
        quantity: i.quantity,
      })),
      address: addressFrom(form),
      email: form.get("email"),
      shippingOptionId: "standard",
      couponCode: String(form.get("couponCode") ?? "")
        .trim()
        .toUpperCase(),
      paymentMethod: "COD",
    };
    try {
      const result = await request("/checkout/quote", "POST", input);
      setQuote(result.data);
      setPayload(input);
      key.current = crypto.randomUUID();
    } catch (err) {
      setFailure(err);
    } finally {
      setBusy(false);
    }
  }
  async function place() {
    setBusy(true);
    setFailure(null);
    try {
      const result = await request(
        "/orders",
        "POST",
        { ...payload, quoteId: quote.quoteId },
        { "Idempotency-Key": key.current },
      );
      sessionStorage.setItem(
        "chronolux.confirmation",
        JSON.stringify(result.data),
      );
      await request("/cart/clear", "POST");
      navigate("/order-confirmation", { replace: true });
    } catch (err: any) {
      setFailure(err);
      if (err.code === "QUOTE_CHANGED" && err.details) {
        setQuote(err.details);
        key.current = crypto.randomUUID();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container section">
      <div className="page-intro">
        <p className="eyebrow">ONE LAST DETAIL</p>
        <h1>Checkout</h1>
        <p>
          <LockKeyhole size={16} /> Cash on delivery · Demo checkout
        </p>
      </div>
      <State loading={isLoading} error={error} empty={items?.length === 0} />
      {items?.length > 0 && (
        <div className="checkout-layout">
          <div>
            {!user && (
              <p className="notice">
                Continue as a guest, or{" "}
                <Link to="/login?redirect=/checkout">sign in</Link>. Guest order
                access is sent through a secure email link; configure SMTP to
                receive it locally.
              </p>
            )}
            {quote ? (
              <section className="review">
                <h2>Review your order</h2>
                <p>{payload.email}</p>
                <address>
                  {payload.address.recipient}
                  <br />
                  {payload.address.line1}
                  <br />
                  {payload.address.city}, Pakistan
                  <br />
                  {payload.address.phone}
                </address>
                <p>Standard shipping · Cash on delivery</p>
                <p className="notice">
                  {quote.notice ||
                    "Review the approved store policies before placing your order."}
                </p>
                <div className="button-row">
                  <button
                    className="secondary"
                    onClick={() => setQuote(undefined)}
                    disabled={busy}
                  >
                    Edit details
                  </button>
                  <button onClick={place} disabled={busy}>
                    {busy ? "Placing order…" : "Place demo COD order"}
                  </button>
                </div>
              </section>
            ) : (
              <form onSubmit={review}>
                <h2>Contact & delivery</h2>
                <Field
                  label="Email address"
                  name="email"
                  type="email"
                  defaultValue={user?.email}
                  autoComplete="email"
                />
                {addresses?.data?.length > 0 && (
                  <Field label="Saved address">
                    <select
                      onChange={(e) =>
                        setAddress(
                          addresses.data.find(
                            (a: any) => a.id === e.target.value,
                          ) ?? {},
                        )
                      }
                    >
                      <option value="">Enter a new address</option>
                      {addresses.data.map((a: any) => (
                        <option key={a.id} value={a.id}>
                          {a.recipient} · {a.city} · {a.line1}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <AddressFields key={address.id ?? "new"} value={address} />
                <h2>Shipping & payment</h2>
                <label className="check-field">
                  <input
                    type="radio"
                    name="shippingOptionId"
                    value="standard"
                    defaultChecked
                  />{" "}
                  Standard delivery · rate shown in quote
                </label>
                <label className="check-field">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="COD"
                    defaultChecked
                  />{" "}
                  Cash on delivery
                </label>
                <p className="muted">
                  Online payments are disabled pending provider approval.
                </p>
                <Field
                  label="Coupon code (optional)"
                  name="couponCode"
                  required={false}
                />
                <button disabled={busy}>
                  {busy ? "Checking prices…" : "Review order"}
                </button>
              </form>
            )}
            <Message error={failure} />
          </div>
          <aside className="order-summary">
            <h2>Your selection</h2>
            {items.map((i: any) => (
              <div className="summary-line" key={i.variantId}>
                <span>
                  {i.title} × {i.quantity}
                </span>
                <span>{money(i.price * i.quantity)}</span>
              </div>
            ))}
            <Summary
              q={quote}
              subtotal={items.reduce(
                (s: number, i: any) => s + i.price * i.quantity,
                0,
              )}
            />
            <p className="muted">
              Prices in PKR. Demo tax defaults to zero; shipping and policies
              require owner approval.
            </p>
            <Link to="/policies/terms">Draft terms</Link> ·{" "}
            <Link to="/policies/returns">Draft returns</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
export function Confirmation() {
  let order;
  try {
    order = JSON.parse(
      sessionStorage.getItem("chronolux.confirmation") ?? "null",
    );
  } catch {
    /* invalid local state */
  }
  return (
    <div className="container section confirmation">
      <CheckCircle2 size={48} />
      <p className="eyebrow">A MOMENT TO LOOK FORWARD TO</p>
      <h1>{order ? "Your order is confirmed." : "Order confirmation"}</h1>
      {order ? (
        <>
          <p>
            Reference <strong>{order.orderNumber}</strong>
          </p>
          <p>{money(order.total)} · Cash on delivery · Payment pending</p>
          <p>
            Confirmation email is queued. Delivery requires configured SMTP.
            <br />
            Guest order access uses the secure link in that email.
          </p>
          <Link className="button" to="/shop">
            Continue exploring
          </Link>
          <Link className="underlined" to="/account/orders">
            Your account orders
          </Link>
        </>
      ) : (
        <>
          <p>Place an order to see its confirmation here.</p>
          <Link className="button" to="/shop">
            Explore watches
          </Link>
        </>
      )}
    </div>
  );
}
export function OrderDetail({ admin = false }: { admin?: boolean }) {
  const { id } = useParams();
  const location = useLocation();
  const [token, setToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [result, setResult] = useState<any>();
  const [failure, setFailure] = useState<any>();
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, error, isLoading, refetch } = useGetQuery(
    `${admin ? "/admin" : ""}/orders/${id}`,
    { skip: !id },
  );
  const order = result ?? data?.data;
  const guest = !id;
  async function action(path: string, body?: any) {
    setBusy(true);
    setFailure(null);
    try {
      const r = await request(
        path,
        "POST",
        body,
        guest ? { "X-Order-Token": token } : {},
      );
      if (path.endsWith("/cancel")) setResult(r.data);
      else setSuccess("Return request recorded.");
      if (id) void refetch();
    } catch (err) {
      setFailure(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container section">
      <p className="eyebrow">YOUR ORDER, AT A GLANCE</p>
      <h1>{guest ? "Track your order" : "Order details"}</h1>
      {guest && (
        <form
          className="narrow"
          onSubmit={async (e) => {
            e.preventDefault();
            setFailure(null);
            try {
              setResult(
                (
                  await request("/track", "GET", undefined, {
                    "X-Order-Token": token,
                  })
                ).data,
              );
            } catch (err) {
              setFailure(err);
            }
          }}
        >
          <p>
            Open the secure link in your confirmation email or paste its token
            below. Order numbers alone cannot access an order.
          </p>
          <Field label="Secure order token">
            <input
              required
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </Field>
          <button>Find order</button>
        </form>
      )}
      {id && <State loading={isLoading} error={error} />}
      <Message error={failure} success={success} />
      {order && (
        <>
          <div className="order-header">
            <div>
              <h2>{order.orderNumber}</h2>
              <p>
                {order.fulfillmentStatus.replaceAll("_", " ")} ·{" "}
                {order.paymentStatus}
              </p>
            </div>
            <strong>{money(order.total)}</strong>
          </div>
          <div className="checkout-layout">
            <div>
              {order.items.map((i: any) => (
                <div className="summary-line" key={i.variantId}>
                  <span>
                    {i.title} × {i.quantity}
                  </span>
                  <span>{money(i.unitPrice * i.quantity)}</span>
                </div>
              ))}
              <h2>Status history</h2>
              <ol className="timeline">
                {order.statusHistory.map((h: any, i: number) => (
                  <li key={i}>
                    <strong>{h.status.replaceAll("_", " ")}</strong>
                    <time dateTime={h.at}>
                      {new Date(h.at).toLocaleString("en-PK", {
                        timeZone: "Asia/Karachi",
                      })}
                    </time>
                  </li>
                ))}
              </ol>
              {order.tracking && (
                <p>
                  Tracking reference: <strong>{order.tracking}</strong>
                </p>
              )}
              {["CONFIRMED", "PACKING"].includes(order.fulfillmentStatus) && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => action(`/orders/${order.id}/cancel`)}
                >
                  Request cancellation
                </button>
              )}
              {order.fulfillmentStatus === "DELIVERED" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const items = order.items
                      .map((i: any) => ({
                        variantId: i.variantId,
                        quantity: Number(form.get(i.variantId)),
                      }))
                      .filter((i: any) => i.quantity > 0);
                    void action(`/orders/${order.id}/returns`, {
                      items,
                      reason: form.get("reason"),
                    });
                  }}
                >
                  <h2>Request a return</h2>
                  {order.items.map((i: any) => (
                    <Field
                      key={i.variantId}
                      label={`${i.title} quantity`}
                      name={i.variantId}
                      type="number"
                      min="0"
                      max={i.quantity}
                      defaultValue={0}
                    />
                  ))}
                  <Field label="Reason">
                    <textarea name="reason" required minLength={10} />
                  </Field>
                  <button disabled={busy}>Submit return request</button>
                </form>
              )}
            </div>
            <aside className="order-summary">
              <h2>Delivery details</h2>
              <address>
                {order.address.recipient}
                <br />
                {order.address.line1}
                <br />
                {order.address.line2}
                <br />
                {order.address.city}, {order.address.country}
              </address>
              <Summary q={order} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
