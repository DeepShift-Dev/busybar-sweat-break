// The app's client for the BUSY Bar it runs on: the seven calls the app makes, under the device library's names.
//
// It stands in for the library's client (`new BusyBar()` from @busy-app/busy-lib), which loads all 52 of the bar's
// API calls and a general request layer: about 27 KiB of code, held in memory the whole time the app runs. Without it
// the app fits in the bar's default heap. The requests are the ones the library sends: POST and DELETE
// /api/display/draw, POST and DELETE /api/audio/play, GET /api/apps/settings, GET /api/wifi/status and GET /api/time. The library also asks the bar for
// its API version first and sends it back in an X-API-Sem-Ver header; the bar takes requests without that header
// (firmware 1.4.1 and 1.3.1).
//
// The library's types still describe the requests, so the elements are checked as before. No timeout is set here:
// the runtime's fetch gives up by itself after 5 seconds without an answer.
import type { AppSettingsDocument, AppsSettingsGetParams, AudioPlayParams, DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";

/** The bar's HTTP API: the bar the app runs on, unless the app was built for another (`busy-cli build --addr`). */
const API = `${/^https?:\/\//i.test(__BUSY_ADDR__) ? "" : "http://"}${__BUSY_ADDR__.trim().replace(/\/+$/, "")}/api`;

/** What the bar said was wrong, from an answer like {"error":"..."}; null when it said nothing readable. */
function complaint(text: string): string | null {
  try {
    const said: unknown = JSON.parse(text);
    if (said !== null && typeof said === "object") {
      const { error, message } = said as { error?: unknown; message?: unknown };
      if (typeof error === "string") return error;
      if (typeof message === "string") return message;
    }
    return null;
  } catch {
    return text === "" ? null : text;
  }
}

/** Sends one request and gives the answer's text; an answer other than 2xx is thrown as an Error with the bar's words. */
async function send(method: "GET" | "POST" | "DELETE", path: string, body?: object): Promise<string> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  if (!res.ok) throw new Error(complaint(text) ?? `HTTP ${res.status}`);
  return text;
}

export const device = {
  /** Draws elements (an element drawn again under its id replaces it). Priority 50 unless given, as in the library. */
  async DisplayDraw(params: DisplayDrawParams): Promise<void> {
    await send("POST", "/display/draw", { ...params, priority: params.priority ?? 50 });
  },

  /** Takes away the app's elements: the ones named, or all of them. */
  async DisplayClear(params: DisplayClearParams = {}): Promise<void> {
    await send("DELETE", "/display/draw", params);
  },

  /** Plays one of the app's sounds (`path`, under the app's folder) or one of the bar's own (`stock_path`). */
  async AudioPlay(params: AudioPlayParams): Promise<void> {
    await send("POST", "/audio/play", params);
  },

  /** Stops the sound that is playing; the bar refuses it when none is. */
  async AudioStop(): Promise<void> {
    await send("DELETE", "/audio/play");
  },

  /** The app's settings: every field's saved value, or its default while nothing is saved. */
  async AppsSettingsGet(params: AppsSettingsGetParams): Promise<AppSettingsDocument> {
    return JSON.parse(await send("GET", `/apps/settings?app_id=${encodeURIComponent(params.app_id)}`)) as AppSettingsDocument;
  },

  /** The bar's clock, in whole seconds (`timestamp`, an ISO date and time): skew.ts measures the app's against it. */
  async TimeGet(): Promise<{ timestamp?: unknown }> {
    return JSON.parse(await send("GET", "/time")) as { timestamp?: unknown };
  },

  /** The bar's Wi-Fi: its address on the home network (`ip_config.address`), for "name it in the web page". */
  async WifiStatusGet(): Promise<{ ip_config?: { address?: string } }> {
    return JSON.parse(await send("GET", "/wifi/status")) as { ip_config?: { address?: string } };
  },
};
