import { useState } from "react";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import {
  acceptSession,
  request,
  useGetQuery,
  useSendMutation,
} from "../services/api";
import { Field, Message, State, money } from "../components/ui";
import { AddressFields, addressFrom } from "./Commerce";
export function Auth() {
  const { pathname, hash } = useLocation();
  const [params] = useSearchParams();
  const register = pathname === "/register",
    forgot = pathname === "/forgot-password",
    reset = pathname === "/reset-password";
  const [error, setError] = useState<any>();
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const user = useSelector((s: RootState) => s.auth.user);
  const redirect = params.get("redirect");
  if (user && !forgot && !reset)
    return (
      <Navigate
        to={
          redirect?.startsWith("/") && !redirect.startsWith("//")
            ? redirect
            : "/account"
        }
        replace
      />
    );
  return (
    <section className="auth-page">
      <div className="auth-aside">
        <p className="eyebrow">THE CHRONOLUX COLLECTIVE</p>
        <h1>
          A little time
          <br />
          for yourself.
        </h1>
        <img
          src="/watch-4.svg"
          alt="Illustrated field watch from our demonstration collection"
          width="400"
          height="480"
        />
      </div>
      <div className="auth-form">
        <p className="eyebrow">WELCOME TO CHRONOLUX</p>
        <h2>
          {register
            ? "Make yourself at home."
            : forgot
              ? "Forgot your password?"
              : reset
                ? "A fresh start."
                : "Good to see you again."}
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            setSuccess("");
            const form = new FormData(e.currentTarget);
            const payload = reset
              ? {
                  token: new URLSearchParams(hash.slice(1)).get("token"),
                  password: form.get("password"),
                }
              : {
                  email: form.get("email"),
                  ...(!forgot ? { password: form.get("password") } : {}),
                  ...(register ? { name: form.get("name") } : {}),
                };
            try {
              const result = await request(
                `/auth/${register ? "register" : forgot ? "forgot-password" : reset ? "reset-password" : "login"}`,
                "POST",
                payload,
              );
              if (forgot || reset) setSuccess(result.data.message);
              else acceptSession(result.data);
            } catch (err) {
              setError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          {register && (
            <Field label="Full name" name="name" autoComplete="name" />
          )}
          {!reset && (
            <Field
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
            />
          )}
          {!forgot && (
            <Field
              label="Password (12–72 characters)"
              name="password"
              type="password"
              minLength={12}
              maxLength={72}
              autoComplete={
                register || reset ? "new-password" : "current-password"
              }
            />
          )}
          <Message error={error} success={success} />
          <button disabled={busy}>
            {busy
              ? "Please wait…"
              : register
                ? "Create account"
                : forgot
                  ? "Send reset link"
                  : reset
                    ? "Update password"
                    : "Sign in"}
          </button>
        </form>
        {!register && !forgot && !reset && (
          <Link to="/forgot-password">Forgot password?</Link>
        )}
        <p>
          {register ? "Already have an account?" : "New to ChronoLux?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
        {reset && <Link to="/login">Return to sign in</Link>}
        <p className="muted">
          Demo store. Email reset links need a configured email adapter.
        </p>
      </div>
    </section>
  );
}
export function Protected({ admin = false }: { admin?: boolean }) {
  const { user, ready } = useSelector((s: RootState) => s.auth);
  const location = useLocation();
  if (!ready) return <State loading />;
  if (!user)
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  if (admin && user.role === "CUSTOMER")
    return (
      <div className="container section">
        <h1>Access restricted</h1>
        <p>You do not have staff permissions.</p>
        <Link to="/account">Return to your account</Link>
      </div>
    );
  return <Outlet />;
}
export function AccountLayout() {
  return (
    <div className="container section">
      <p className="eyebrow">YOUR CHRONOLUX</p>
      <h1>My account</h1>
      <nav className="tabs" aria-label="Account">
        <NavLink end to="/account">
          Profile
        </NavLink>
        <NavLink to="/account/orders">Orders</NavLink>
        <NavLink to="/account/addresses">Addresses</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
export function Profile() {
  const user = useSelector((s: RootState) => s.auth.user);
  const { data } = useGetQuery("/me");
  const [send, { error, isLoading }] = useSendMutation();
  const [success, setSuccess] = useState("");
  const u = data?.data ?? user;
  return (
    <div className="narrow">
      <h2>Your details</h2>
      <form
        key={u?.id}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await send({
              path: "/me",
              method: "PATCH",
              body: { name: f.get("name"), phone: f.get("phone") },
            }).unwrap();
            setSuccess("Your profile is updated.");
          } catch {
            /* shown below */
          }
        }}
      >
        <Field label="Name" name="name" defaultValue={u?.name} />
        <Field
          label="Phone (optional)"
          name="phone"
          type="tel"
          required={false}
          defaultValue={u?.phone}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          value={u?.email ?? ""}
          readOnly
        />
        <button disabled={isLoading}>Save profile</button>
      </form>
      <Message error={error} success={success} />
      <details>
        <summary>Privacy & account deletion</summary>
        <p>
          Submit an account-deletion request for owner review against approved
          retention requirements.
        </p>
        <button
          className="secondary"
          onClick={async () => {
            try {
              const r = await send({ path: "/me/deletion-request" }).unwrap();
              setSuccess(r.data.message);
            } catch {
              /* shown */
            }
          }}
        >
          Request account deletion
        </button>
      </details>
    </div>
  );
}
export function Addresses() {
  const { data, error, isLoading } = useGetQuery("/me/addresses");
  const [edit, setEdit] = useState<any>({});
  const [send, { error: saveError }] = useSendMutation();
  return (
    <div>
      <h2>Saved addresses</h2>
      <State loading={isLoading} error={error} />
      <div className="address-grid">
        {data?.data?.map((a: any) => (
          <article className="panel" key={a.id}>
            <h3>
              {a.recipient} {a.isDefault && <small>· Default</small>}
            </h3>
            <p>
              {a.line1}
              <br />
              {a.city}
              <br />
              {a.phone}
            </p>
            <div className="button-row">
              <button className="secondary" onClick={() => setEdit(a)}>
                Edit
              </button>
              <button
                className="text-button"
                onClick={() =>
                  send({ path: `/me/addresses/${a.id}`, method: "DELETE" })
                }
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      <form
        className="panel"
        key={edit.id ?? "new"}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await send({
              path: `/me/addresses${edit.id ? `/${edit.id}` : ""}`,
              method: edit.id ? "PATCH" : "POST",
              body: {
                ...addressFrom(f),
                isDefault: f.get("isDefault") === "on",
              },
            }).unwrap();

            setEdit({});
          } catch {
            /* displayed */
          }
        }}
      >
        <h2>{edit.id ? "Edit address" : "Add an address"}</h2>
        <AddressFields value={edit} />
        <label className="check-field">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={edit.isDefault}
          />{" "}
          Use as default
        </label>
        <Message error={saveError} />
        <div className="button-row">
          <button>Save address</button>
          {edit.id && (
            <button
              type="button"
              className="secondary"
              onClick={() => setEdit({})}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
export function Orders() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useGetQuery(`/orders?page=${page}`);
  return (
    <>
      <h2>Your orders</h2>
      <State
        loading={isLoading}
        error={error}
        empty={data?.data?.length === 0}
      />
      <div className="order-list">
        {data?.data?.map((o: any) => (
          <Link
            className="order-header panel"
            key={o.id}
            to={`/account/orders/${o.id}`}
          >
            <div>
              <h3>{o.orderNumber}</h3>
              <p>
                {new Date(o.createdAt).toLocaleDateString("en-PK", {
                  timeZone: "Asia/Karachi",
                })}{" "}
                · {o.fulfillmentStatus}
              </p>
            </div>
            <strong>{money(o.total)}</strong>
            <span>View order</span>
          </Link>
        ))}
      </div>
      {data?.meta?.total > 20 && (
        <div className="pagination">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>Page {page}</span>
          <button
            disabled={page * 20 >= data.meta.total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
