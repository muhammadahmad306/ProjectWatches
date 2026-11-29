import { configureStore } from "@reduxjs/toolkit";
import { api, authSlice, onSessionChanged } from "../services/api";
export const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer, auth: authSlice.reducer },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});
onSessionChanged((user) => {
  store.dispatch(
    user ? authSlice.actions.signedIn(user) : authSlice.actions.signedOut(),
  );
  store.dispatch(api.util.invalidateTags(["Data"]));
});
export type RootState = ReturnType<typeof store.getState>;
