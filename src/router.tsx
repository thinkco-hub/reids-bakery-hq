import { createBrowserRouter } from "react-router";
import App from "./App";
import CrashFallback from "./components/common/CrashFallback";

/** Single catch-all route keeps the shell's feature hooks above the outlet and yields one errorElement
 *  crash boundary; swap the history implementation here for hosts that cannot rewrite paths. */
export const router = createBrowserRouter([
  { path: "/*", element: <App />, errorElement: <CrashFallback /> },
]);
