import { redirect } from "react-router";

// The code screen lives at the root now; keep old links working.
export function loader() {
  return redirect("/");
}
