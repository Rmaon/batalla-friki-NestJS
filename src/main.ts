import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // CORS para HTTP - acepta cualquier origen incluido file://
  app.enableCors({
    origin: (origin, cb) => cb(null, true),
    credentials: false,
  });

  // Adaptador Socket.IO con CORS explícito
  app.useWebSocketAdapter(new IoAdapter(app));

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  await app.listen(process.env.PORT || 3000, '127.0.0.1');
  console.log(`🚀 Server running on http://127.0.0.1:${process.env.PORT || 3000}`);
}
bootstrap();
