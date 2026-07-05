import { pathToFileURL } from "node:url";

async function run() {
  const origFetch = globalThis.fetch;
  try {
    const res = await origFetch("https://restcountries.com/v3.1/name/united%20states?fields=currencies");
    console.log("SUCCESS: Fetch without bind worked. Status:", res.status);
  } catch (err) {
    console.error("ERROR: Fetch without bind failed:", err);
  }
}

run();
