import { redirect } from "next/navigation";

export default async function ShareRedirect({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  redirect(`/r/${token}`);
}
