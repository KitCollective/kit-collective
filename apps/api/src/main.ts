import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "./app.module.js";
import { corsOptions } from "./config/cors-origins.js";
import { apiListenHost } from "./config/listen-host.js";
import { apiServerOptions } from "./config/server-options.js";

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(apiServerOptions),
    // /v1/ingest verifies the HMAC over the exact body.
    { rawBody: true },
  );
  app.enableCors(corsOptions);
  app.setGlobalPrefix("v1");
  const port = Number(process.env.PORT ?? 3000);
  const host = apiListenHost();
  await app.listen({
    port,
    host,
    ...(host === "::" ? { ipv6Only: false } : {}),
  });
}

bootstrap();
