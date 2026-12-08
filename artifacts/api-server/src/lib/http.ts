import type { Request } from "express";

export function intParam(req: Request, name: string): number {
  const raw = req.params[name];
  const v = Array.isArray(raw) ? raw[0] : raw;
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : NaN;
}

export function requestOrigin(req: Request): string | null {
  const host = req.get("x-forwarded-host") ?? req.get("host");
  if (!host) return null;
  const proto = req.get("x-forwarded-proto") ?? "https";
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}
