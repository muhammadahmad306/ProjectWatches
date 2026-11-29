import { request } from "../services/api";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
export const money = (value: number) =>
  new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format((value ?? 0) / 100);
export function State({
  loading,
  error,
  empty,
}: {
  loading?: boolean;
  error?: any;
  empty?: boolean;
}) {
  if (loading)
    return (
      <div className="loading" role="status">
        Loading your next moment…
      </div>
    );
  if (error)
    return (
      <div className="notice error" role="alert">
        {error.message ??
          "Could not connect to the store. Check that the API is running."}
        <button onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  if (empty)
    return (
      <div className="empty">
        <h2>Nothing here just yet.</h2>
        <p>Find something that feels like you.</p>
        <Link className="button" to="/shop">
          Explore the collection
        </Link>
      </div>
    );
  return null;
}
export function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required = true,
  children,
  ...props
}: any) {
  return (
    <label className="field">
      <span>{label}</span>
      {children ?? (
        <input
          name={name}
          type={type}
          defaultValue={defaultValue}
          required={required}
          {...props}
        />
      )}
    </label>
  );
}
export function Message({ error, success }: { error?: any; success?: string }) {
  return (
    <>
      {error && (
        <div className="notice error" role="alert">
          <p>{error.message ?? String(error)}</p>
          {error.fieldErrors?.fieldErrors && (
            <ul>
              {Object.entries(error.fieldErrors.fieldErrors).map(
                ([field, messages]) => (
                  <li key={field}>
                    {field}: {(messages as string[]).join(", ")}
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      )}
      {success && (
        <p className="notice" role="status">
          {success}
        </p>
      )}
    </>
  );
}
export function imageProps(
  url: string,
  sizes = "(max-width: 600px) 44vw, (max-width: 900px) 40vw, 25vw",
) {
  const cloudinary =
    url.startsWith("https://res.cloudinary.com/") && url.includes("/upload/");
  return {
    src: url,
    ...(cloudinary
      ? {
          srcSet: [320, 640, 960, 1280]
            .map(
              (width) =>
                `${url.replace("/upload/", `/upload/c_limit,w_${width},f_auto,q_auto/`)} ${width}w`,
            )
            .join(", "),
          sizes,
        }
      : {}),
  };
}
export function ProductCard({ product: p }: { product: any }) {
  return (
    <article className="product-card">
      <Link className="product-image" to={`/products/${p.slug}`}>
        <img
          {...imageProps(p.images[0].url)}
          alt={p.images[0].alt}
          loading="lazy"
          width="600"
          height="720"
        />
        {p.available === 0 && <span className="badge">Out of stock</span>}
      </Link>
      <div className="product-meta">
        <p>
          {p.specs.movement} · {p.specs.caseSize}
        </p>
        <Link to={`/products/${p.slug}`}>
          <h3>{p.title}</h3>
        </Link>
        <span>{money(p.price ?? p.variants[0]?.price)}</span>
      </div>
    </article>
  );
}
export function ScrollTop() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (first.current) {
      first.current = false;
      return;
    }
    const main = document.querySelector("main");
    main?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="container section">
        <h1>Something went wrong.</h1>
        <p>Please reload the page to try again.</p>
        <button onClick={() => window.location.reload()}>Reload</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
export function Newsletter() {
  const [status, setStatus] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const email = String(new FormData(form).get("email"));
        try {
          const result = await request("/contact", "POST", {
            name: "Newsletter subscriber",
            email,
            message: "Please record my interest in the newsletter.",
            purpose: "newsletter",
          });
          setStatus(result.data.message);
          form.reset();
        } catch (error: any) {
          setStatus(error.message);
        }
      }}
    >
      <label htmlFor="newsletter">An occasional note on time.</label>
      <div className="newsletter-input">
        <input
          id="newsletter"
          name="email"
          type="email"
          required
          placeholder="Your email address"
        />
        <button type="submit">Subscribe</button>
      </div>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
