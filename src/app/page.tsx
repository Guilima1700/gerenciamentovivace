import { redirect } from "next/navigation";
import { authorized } from "@/lib/access";
export default async function Home() {
  const {profile}=await authorized();
  redirect(profile.role==="motoboy"?"/painel/entregas":"/painel/dashboard");
}
