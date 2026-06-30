export function jsonOk<T>(data: T, status = 200): Response {
  return Response.json({ success: true, data }, { status });
}

export function jsonCreated<T>(data: T): Response {
  return jsonOk(data, 201);
}
