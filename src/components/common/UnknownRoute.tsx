import React from "react";
import { Link, useLocation } from "react-router";
import { PATH_BY_TAB } from "../../routes";
import { DEFAULT_TAB } from "../../utils/permissions";

/** Unmatched-path screen, distinct from RecordNotFound (missing id) and from RequireTab's bounce for
 *  out-of-role tabs; pathname is echoed percent-encoded as useLocation holds it. */
export default function UnknownRoute() {
  const { pathname } = useLocation();

  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-10 w-full">
      <section className="bg-white border border-gray-200 rounded-lg shadow-sm p-6 md:p-8">
        <h2 className="text-3xl font-bold text-ink">Page not found</h2>
        <p className="text-gray-500 mt-2">
          There is no screen at <code className="font-mono break-all">{pathname}</code>
        </p>

        {/* Every role's ROLE_TABS includes dashboard, so this exit always lands. */}
        <Link
          to={PATH_BY_TAB[DEFAULT_TAB]}
          className="inline-flex mt-6 px-4 py-2.5 rounded-lg bg-espresso hover:bg-espresso-deep text-white font-bold text-sm shadow-sm transition-colors"
        >
          Go to Dashboard
        </Link>
      </section>
    </div>
  );
}
