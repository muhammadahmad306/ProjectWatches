import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ShoppingBag, UserRound, Menu, X, Search } from "lucide-react";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import { useGetQuery, logout } from "../services/api";
import { Newsletter, ScrollTop } from "./ui";
export function Layout() {
  const [open, setOpen] = useState(false);
  const { data: cart } = useGetQuery("/cart");
  const { data: store } = useGetQuery("/store");
  const user = useSelector((s: RootState) => s.auth.user);
  const navigate = useNavigate();
  const count =
    cart?.data?.items?.reduce((s: number, i: any) => s + i.quantity, 0) ?? 0;
  return (
    <>
      <ScrollTop />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="announcement">
        DEMONSTRATION STORE{" "}
        <span>Illustrative products, prices & policies</span>
      </div>
      <header className="header">
        <div className="header-inner">
          <button
            className="icon mobile-toggle"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <Link className="wordmark" to="/">
            {store?.data?.brand ?? "ChronoLux"}
            <span>THE ART OF KEEPING TIME</span>
          </Link>
          <nav
            className={open ? "main-nav open" : "main-nav"}
            aria-label="Main navigation"
          >
            {[
              ["/shop", "All watches"],
              ["/collections/dress", "Dress"],
              ["/collections/everyday", "Everyday"],
              ["/collections/sport", "Sport"],
              ["/about", "Our story"],
            ].map(([href, label]) => (
              <NavLink key={href} to={href} onClick={() => setOpen(false)}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            <Link
              className="icon search-icon"
              to="/shop"
              aria-label="Search watches"
            >
              <Search size={20} />
            </Link>
            <Link
              className="icon"
              to={user ? "/account" : "/login"}
              aria-label="Your account"
            >
              <UserRound size={20} />
            </Link>
            <Link
              className="icon bag"
              to="/cart"
              aria-label={`Shopping bag, ${count} items`}
            >
              <ShoppingBag size={20} />
              {count > 0 && <span>{count}</span>}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer>
        <div className="container footer-grid">
          <div>
            <Link className="wordmark" to="/">
              ChronoLux
            </Link>
            <p>For a life well timed.</p>
            <p className="muted">
              A demonstration collection.
              <br />
              Made for considered moments.
            </p>
          </div>
          <div>
            <h2>Explore</h2>
            <Link to="/shop">All watches</Link>
            <Link to="/track">Track an order</Link>
            <Link to="/about">Our story</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/faq">FAQ</Link>
            {user && (
              <>
                <Link to="/account">My account</Link>
                {user.role !== "CUSTOMER" && (
                  <Link to="/admin">Store administration</Link>
                )}
                <button
                  className="text-button"
                  onClick={async () => {
                    await logout();
                    navigate("/");
                  }}
                >
                  Sign out
                </button>
              </>
            )}
          </div>
          <div>
            <h2>Good to know</h2>
            {["shipping", "returns", "warranty", "privacy", "terms"].map(
              (slug) => (
                <Link to={`/policies/${slug}`} key={slug}>
                  {slug[0].toUpperCase() + slug.slice(1)}
                </Link>
              ),
            )}
          </div>
          <div className="footer-newsletter">
            <Newsletter />
            <p className="muted">Demo subscriptions record interest only.</p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} ChronoLux · Demo</span>
          <span>Pakistan · PKR</span>
          <span>Cash on delivery · Online payment disabled</span>
        </div>
      </footer>
    </>
  );
}
