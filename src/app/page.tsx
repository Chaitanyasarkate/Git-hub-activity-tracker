import { Dashboard } from "@/components/Dashboard";
import { getRecentSearches } from "@/lib/db/history";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  const [history, resolvedParams] = await Promise.all([
    getRecentSearches(12),
    searchParams,
  ]);

  const initialUsername = resolvedParams.user?.trim() || undefined;
  const githubTokenConfigured = Boolean(process.env.GITHUB_TOKEN?.trim());

  return (
    <Dashboard
      initialHistory={history}
      initialUsername={initialUsername}
      githubTokenConfigured={githubTokenConfigured}
    />
  );
}
