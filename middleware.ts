import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export default function middleware(_request: NextRequest) {
  void _request
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
}
