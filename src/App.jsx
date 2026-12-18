import { Outlet } from "react-router-dom";
import { useTodoReminder } from "@/features/todos/useTodoReminder";

export default function App() {
  useTodoReminder();
  return <Outlet />;
}
