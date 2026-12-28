import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { PATH_BY_TAB, isWithinPath, tabFromPath } from "../routes";
import { useCanUseSidebarRail, useIsPhoneViewport } from "../utils/responsive";

/** Owns navigation: the URL-named tab, drawer state and viewport classes. Viewport size comes from
 *  media-query listeners that fire on crossings; `tabFromPath` deliberately returns null for record routes. */
export function useNavigation() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // The URL this browser session started on. Everything behind it was pushed by
  // the app and can be popped; everything at it has nothing behind it.
  const entryPath = useRef(pathname);
  const activeTab = tabFromPath(pathname);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // null = the group follows the route it owns; a boolean = someone clicked the
  // header, and that choice outlasts the route it was made on.
  const [inventoryGroup, setInventoryGroup] = useState<boolean | null>(null);
  const [reportsGroup, setReportsGroup] = useState<boolean | null>(null);
  const canUseSidebarRail = useCanUseSidebarRail();
  const isPhoneViewport = useIsPhoneViewport();

  const isInventoryExpanded =
    inventoryGroup ?? isWithinPath(PATH_BY_TAB.inventory, pathname);
  const isReportsExpanded =
    reportsGroup ?? isWithinPath(PATH_BY_TAB["reports-dashboard"], pathname);

  /** Leaves a record URL for its list: pops when the app pushed the record, navigates when the
   *  record is the entry point (typed or bookmarked id), where popping would leave the app. */
  const backToList = (listPath: string) => {
    if (pathname === entryPath.current) {
      navigate(listPath);
      return;
    }
    navigate(-1);
  };

  return {
    activeTab,
    backToList,
    isSidebarOpen,
    setIsSidebarOpen,
    isInventoryExpanded,
    setIsInventoryExpanded: setInventoryGroup,
    isReportsExpanded,
    setIsReportsExpanded: setReportsGroup,
    canUseSidebarRail,
    isPhoneViewport,
  };
}
