import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";

import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { ThemeProvider } from "./lib/theme";
import { ToastProvider } from "./components/ui/toast";

import AppShell from "./components/AppShell";
import DashboardPage from "./features/dashboard/DashboardPage";
import TodoPage from "./features/todos/TodoPage";
import SchedulePage from "./features/schedules/SchedulePage";
import FinancePage from "./features/finance/FinancePage";
import ToolsPage from "./features/tools/ToolsPage";
import LocalSharePage from "./features/tools/LocalSharePage";
import SettingsPage from "./features/settings/SettingsPage";
import NotificationsPage from "./features/notifications/NotificationsPage";
import EditorPage from "./features/editor/EditorPage";
import AnimePage from "./features/anime/AnimePage";
import GithubPage from "./features/social/GithubPage";
import FacebookPage from "./features/social/FacebookPage";
import QuranPage from "./features/quran/QuranPage";
import FloatingStopwatchPage from "./features/tools/FloatingStopwatchPage";

const router = createBrowserRouter([
  {
    path: "/floating-stopwatch",
    element: <FloatingStopwatchPage />,
  },
  {
    path: "/",
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <DashboardPage />,
      },
      {
        path: "todos",
        element: <TodoPage />,
      },
      {
        path: "editor",
        element: <EditorPage />,
      },
      {
        path: "schedule",
        element: <SchedulePage />,
      },
      {
        path: "finance",
        element: <FinancePage />,
      },
      {
        path: "tools",
        element: <ToolsPage />,
      },
      {
        path: "tools/local-share",
        element: <LocalSharePage />,
      },
      {
        path: "anime",
        element: <AnimePage />,
      },
      {
        path: "github",
        element: <GithubPage />,
      },
      {
        path: "facebook",
        element: <FacebookPage />,
      },
      {
        path: "quran",
        element: <QuranPage />,
      },
      {
        path: "settings",
        element: <SettingsPage />,
      },
      {
        path: "notifications",
        element: <NotificationsPage />,
      },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </React.StrictMode>,
);

// Sembunyikan splashscreen setelah UI React tampil.
const splash = document.getElementById("splash");
if (splash) {
  window.setTimeout(() => {
    splash.classList.add("splash-hide");
    window.setTimeout(() => splash.remove(), 400);
  }, 250);
}
