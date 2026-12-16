import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { googleConfig } from "@/lib/auth/google";
import LoginCard, { Shell } from "./LoginCard";

export const metadata: Metadata = { title: "Sign in – TaleStream" };

export default function LoginPage() {
  return (
    <Suspense fallback={<Shell><div className="skeleton h-96 w-full" /></Shell>}>
      <Login />
    </Suspense>
  );
}

/** Google is offered only when the server has its keys, which is known at request time, not at build time. */
async function Login() {
  await connection();
  return <LoginCard googleEnabled={googleConfig() !== null} />;
}
