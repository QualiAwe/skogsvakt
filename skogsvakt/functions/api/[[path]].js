// Cloudflare Pages kör den här filen för alla adresser som börjar med /api/
import skogsvakt from "../../src/worker.js";

export const onRequest = ({ request, env }) => skogsvakt.fetch(request, env);
