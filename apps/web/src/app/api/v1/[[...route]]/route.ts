import type { Hono } from "hono";
import { handle } from "hono/vercel";
import { createSpirillionApp } from "@/server/app";
import { getAppRuntime } from "@/server/container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RequestHandler = (req: Request) => Response | Promise<Response>;

let cachedHandler: RequestHandler | null = null;
let initPromise: Promise<RequestHandler> | null = null;

async function getRuntimeApp(): Promise<RequestHandler> {
  if (cachedHandler) {
    return cachedHandler;
  }

  if (!initPromise) {
    initPromise = getAppRuntime()
      .then((appRuntime) => {
        const app = createSpirillionApp({
          storage: appRuntime.storage,
          catalog: appRuntime.catalog,
          compiledRoundsCache: appRuntime.compiledRoundsCache,
        }) as unknown as Hono;
        cachedHandler = handle(app);
        return cachedHandler;
      })
      .catch((err: unknown) => {
        initPromise = null;
        throw err;
      });
  }

  return initPromise;
}

async function dispatch(req: Request): Promise<Response> {
  const handler = await getRuntimeApp();
  return handler(req);
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const OPTIONS = dispatch;
