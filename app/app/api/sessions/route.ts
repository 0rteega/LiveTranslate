export const dynamic = "force-dynamic";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  SUPPORTED_LANGUAGES,
} from "@/lib/constants";

import { prisma } from "@/lib/db";


const SUPPORTED_LANGUAGE_CODES =
  new Set(
    SUPPORTED_LANGUAGES.map(
      (language) => language.code,
    ),
  );


function normalizeAvailableLanguages(
  value: unknown,
): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .filter(
          (
            language,
          ): language is string =>
            typeof language === "string",
        )
        .map((language) =>
          language.trim(),
        )
        .filter((language) =>
          SUPPORTED_LANGUAGE_CODES.has(
            language as (
              typeof SUPPORTED_LANGUAGES
            )[number]["code"],
          ),
        ),
    ),
  );
}


// GET: List sessions
export async function GET() {
  try {
    const sessions =
      await prisma.session.findMany({
        orderBy: {
          createdAt: "desc",
        },
        take: 50,
      });

    return NextResponse.json({
      sessions,
    });
  } catch (error: unknown) {
    console.error(
      "Failed to fetch sessions:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Failed to fetch sessions",
      },
      {
        status: 500,
      },
    );
  }
}


// POST: Create a new session
export async function POST(
  request: NextRequest,
) {
  try {
    const { requireAuth } =
      await import(
        "@/lib/auth-guard"
      );

    const denied =
      await requireAuth();

    if (denied) {
      return denied;
    }

    const body: unknown =
      await request.json();

    if (
      typeof body !== "object" ||
      body === null
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid request body.",
        },
        {
          status: 400,
        },
      );
    }

    const requestBody =
      body as Record<string, unknown>;

    const name =
      typeof requestBody.name === "string" &&
      requestBody.name.trim()
        ? requestBody.name.trim()
        : "Untitled Session";

    const sourceLanguage =
      typeof requestBody.sourceLanguage ===
        "string" &&
      requestBody.sourceLanguage.trim()
        ? requestBody.sourceLanguage.trim()
        : "auto";

    const domain =
      typeof requestBody.domain === "string" &&
      requestBody.domain.trim()
        ? requestBody.domain.trim()
        : "general";

    const customTerms =
      typeof requestBody.customTerms ===
        "string" &&
      requestBody.customTerms.trim()
        ? requestBody.customTerms.trim()
        : null;

    const availableLanguages =
      normalizeAvailableLanguages(
        requestBody.availableLanguages,
      );

    if (
      availableLanguages.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "Select at least one listener language.",
        },
        {
          status: 400,
        },
      );
    }

    const session =
      await prisma.session.create({
        data: {
          name,
          status: "active",
          sourceLanguage,
          availableLanguages,
          domain,
          customTerms,
        },
      });

    return NextResponse.json({
      session,
    });
  } catch (error: unknown) {
    console.error(
      "Failed to create session:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Failed to create session",
      },
      {
        status: 500,
      },
    );
  }
}