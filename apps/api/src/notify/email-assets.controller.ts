import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Controller, Get, Header, NotFoundException, Param, StreamableFile } from "@nestjs/common";
import { EMAIL_ASSET_FILES } from "./assets.js";

const ALLOWED = new Set(EMAIL_ASSET_FILES);

/** `dist/notify` and `src/notify` both sit three levels under the API's `assets` folder. */
function assetDirectory(): string {
  const override = process.env.EMAIL_ASSET_DIR?.trim();
  if (override) {
    return override;
  }
  return path.join(path.dirname(fileURLToPath(import.meta.url)), "../../assets/email");
}

/** Everything in the manifest is a PNG except the one font file E-mail 2.0 loads. */
function contentType(file: string): string {
  return file.endsWith(".ttf") ? "font/ttf" : "image/png";
}

/**
 * Serves the mail images (lockup, headlines, boards, curved edge) and the numeral face over a
 * public, cacheable URL. Names are versioned, so the cache never needs to be told something
 * changed. Only manifest names are served. A mail client loads a font only when the answer
 * allows any origin; the files are public, so every answer does.
 */
@Controller("email/assets")
export class EmailAssetsController {
  @Get(":file")
  @Header("Access-Control-Allow-Origin", "*")
  @Header("Cache-Control", "public, max-age=31536000, immutable")
  async get(@Param("file") file: string): Promise<StreamableFile> {
    if (!ALLOWED.has(file)) {
      throw new NotFoundException();
    }
    try {
      return new StreamableFile(await readFile(path.join(assetDirectory(), file)), {
        type: contentType(file),
      });
    } catch {
      throw new NotFoundException();
    }
  }
}
