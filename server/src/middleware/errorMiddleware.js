import { jsonError } from "../utils/response.js";

export function notFound(req, res) {
  return jsonError(res, "Route not found", 404);
}

export function errorHandler(err, req, res, next) {
  const isDuplicateEmail = err?.code === 11000 && err?.keyPattern?.email;
  const status = isDuplicateEmail ? 409 : err.statusCode || 500;
  const message = isDuplicateEmail
    ? "An account already exists with this email. Please sign in instead."
    : status === 500 ? "Internal server error" : err.message;
  if (status === 500) {
    console.error(JSON.stringify({ message: err.message, stack: err.stack, timestamp: new Date().toISOString() }));
  }
  return jsonError(res, message, status);
}
