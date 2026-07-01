import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { OperatorConsole } from "./_components/operator-console";

export const dynamic = "force-dynamic";

export default async function OperatorPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  return <OperatorConsole />;
}