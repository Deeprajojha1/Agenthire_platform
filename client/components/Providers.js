"use client";

import { Toaster } from "sonner";
import { Provider } from "react-redux";
import { store } from "../store/store.js";

export default function Providers({ children }) {
  return (
    <Provider store={store}>
      {children}
      <Toaster richColors position="top-right" toastOptions={{ duration: 3500 }} />
    </Provider>
  );
}
