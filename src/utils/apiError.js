// Turns an axios error into a short, honest message for the UI so a server or
// database outage is never shown as "not found".
export function describeApiError(err, notFoundMessage = "Not found") {
  const status = err?.response?.status;
  if (status === 404) return notFoundMessage;
  if (!err?.response) {
    return typeof navigator !== "undefined" && navigator.onLine === false
      ? "You're offline and this isn't in the data saved on this device."
      : "Server unreachable — is the backend running?";
  }
  if (err.response.data?.offline) return err.response.data.error;
  const serverMsg = err.response.data?.error;
  return serverMsg ? `Server error: ${serverMsg}` : `Server error (${status})`;
}
