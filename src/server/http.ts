import { NextResponse } from "next/server";
import type { z } from "zod";
import { AppError } from "./errors";
import { normalizeUnknownError } from "./errors";

export async function readJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    throw new AppError("INVALID_JSON", "请求体必须是合法 JSON", 400);
  }
  return schema.parse(payload);
}

export function parseQuery<T>(request: Request, schema: z.ZodType<T>) {
  const url = new URL(request.url);
  return schema.parse(Object.fromEntries(url.searchParams.entries()));
}

export async function handleApi<T>(
  operation: () => T | Promise<T>,
  status = 200,
) {
  try {
    return NextResponse.json(await operation(), { status });
  } catch (error) {
    return errorJson(error);
  }
}

export async function handleNoContent(operation: () => void | Promise<void>) {
  try {
    await operation();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorJson(error);
  }
}

function errorJson(error: unknown) {
  const normalized = normalizeUnknownError(error);
  return NextResponse.json(
    {
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details === undefined
          ? {}
          : { details: normalized.details }),
      },
    },
    { status: normalized.status },
  );
}
