import { NextResponse } from "next/server";

const ANDROID_PACKAGE_ID = "com.asikko.app";

// Filled after `bubblewrap build`: release keystore SHA-256 fingerprint(s).
const CERT_FINGERPRINTS: string[] = [
  "00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00",
];

export async function GET() {
  const statements = CERT_FINGERPRINTS.map((fingerprint) => ({
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: ANDROID_PACKAGE_ID,
      sha256_cert_fingerprints: [fingerprint],
    },
  }));

  return NextResponse.json(statements, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}
