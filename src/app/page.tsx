import { redirect } from "next/navigation";
import { authorized } from "@/lib/access";
export default async function Home() {
  await authorized();
  redirect("/painel/dashboard");
}
