import Link from "next/link";
import Wordmark from "@/components/Wordmark";
import ThemeToggle from "@/components/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm-scroll h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/admin" aria-label="TaleStream admin" className="flex min-h-11 items-center gap-2.5">
            <Wordmark />
            <span className="text-sm text-muted">Admin</span>
          </Link>
          <ThemeToggle />
        </div>
        {children}
      </div>
    </div>
  );
}
