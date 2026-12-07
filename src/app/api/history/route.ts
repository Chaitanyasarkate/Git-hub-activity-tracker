import { NextRequest, NextResponse } from "next/server";
import {
  clearSearchHistory,
  deleteSearchHistoryItem,
  getRecentSearches,
} from "@/lib/db/history";

export async function GET() {
  const history = await getRecentSearches(12);
  return NextResponse.json({ history });
}

export async function DELETE(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("username");
  if (username) {
    await deleteSearchHistoryItem(username);
  } else {
    await clearSearchHistory();
  }
  const history = await getRecentSearches(12);
  return NextResponse.json({ history });
}
