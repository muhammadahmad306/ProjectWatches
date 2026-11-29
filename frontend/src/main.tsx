import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { store } from "./app/store";
import { restore } from "./services/api";
import { State, ErrorBoundary } from "./components/ui";
import { Layout } from "./components/Layout";
import { Home, Shop, Product } from "./pages/Catalog";
import { Cart, Checkout, Confirmation, OrderDetail } from "./pages/Commerce";
import {
  Auth,
  Protected,
  AccountLayout,
  Profile,
  Addresses,
  Orders,
} from "./pages/Account";
import { ContentPage, NotFound } from "./pages/Content";
const AdminLayout = lazy(() =>
  import("./pages/Admin").then((m) => ({ default: m.AdminLayout })),
);
const AdminPage = lazy(() =>
  import("./pages/Admin").then((m) => ({ default: m.AdminPage })),
);
import "./styles/index.css";
void restore();
createRoot(document.getElementById("root")!).render(
  <Provider store={store}>
    <BrowserRouter>
      <ErrorBoundary>
        <Suspense fallback={<State loading />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="shop" element={<Shop />} />
              <Route path="collections/:slug" element={<Shop />} />
              <Route path="products/:slug" element={<Product />} />
              <Route path="cart" element={<Cart />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="order-confirmation" element={<Confirmation />} />
              <Route path="track" element={<OrderDetail />} />
              {["login", "register", "forgot-password", "reset-password"].map(
                (p) => (
                  <Route key={p} path={p} element={<Auth />} />
                ),
              )}
              {["about", "contact", "faq", "policies/:slug"].map((p) => (
                <Route key={p} path={p} element={<ContentPage />} />
              ))}
              <Route element={<Protected />}>
                <Route path="account" element={<AccountLayout />}>
                  <Route index element={<Profile />} />
                  <Route path="addresses" element={<Addresses />} />
                  <Route path="orders" element={<Orders />} />
                </Route>
                <Route path="account/orders/:id" element={<OrderDetail />} />
              </Route>
              <Route element={<Protected admin />}>
                <Route path="admin" element={<AdminLayout />}>
                  <Route index element={<AdminPage />} />
                  <Route path=":section" element={<AdminPage />} />
                </Route>
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  </Provider>,
);
