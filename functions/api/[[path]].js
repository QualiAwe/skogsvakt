// Cloudflare Pages kör den här filen för alla adresser som börjar med /api/
import skogsvakten from "../../src/worker.js";

export const onRequest = ({ request, env }) => skogsvakten.fetch(request, env);
