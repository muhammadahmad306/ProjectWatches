import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useGetQuery, useSendMutation } from "../services/api";
import { Field, Message, State } from "../components/ui";
export function ContentPage() {
  const { slug } = useParams();
  const { pathname } = useLocation();
  const key = slug ?? pathname.slice(1);
  const { data, error, isLoading } = useGetQuery(`/content/${key}`);
  const [send, { error: sendError, isLoading: sending }] = useSendMutation();
  const [success, setSuccess] = useState("");
  return (
    <div className="container section content-page">
      <p className="eyebrow">CHRONOLUX · INFORMATION</p>
      <h1>{data?.data?.title ?? key}</h1>
      <State loading={isLoading} error={error} />
      {data && (
        <>
          {!data.data.approved && (
            <p className="notice">
              Draft information · owner approval required before launch.
            </p>
          )}
          <div className="prose">
            {data.data.body.split("\n\n").map((p: string, i: number) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </>
      )}
      {key === "contact" && (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              const r = await send({
                path: "/contact",
                body: Object.fromEntries(f),
              }).unwrap();
              setSuccess(r.data.message);
            } catch {
              /* shown */
            }
          }}
        >
          <h2>Leave us a note.</h2>
          <Field label="Your name" name="name" />
          <Field label="Email" name="email" type="email" />
          <Field label="Message">
            <textarea required minLength={10} maxLength={5000} name="message" />
          </Field>
          <Message error={sendError} success={success} />
          <button disabled={sending}>
            {sending ? "Sending…" : "Send message"}
          </button>
        </form>
      )}
    </div>
  );
}
export function NotFound() {
  return (
    <div className="container section confirmation">
      <p className="eyebrow">404 · A MOMENT MISPLACED</p>
      <h1>Time to find your way back.</h1>
      <p>This page could not be found.</p>
      <Link className="button" to="/shop">
        Explore watches
      </Link>
    </div>
  );
}
