import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { infisicalLoader } from './infisical/infisical.loader';

async function bootstrap() {
  try {
    const secrets = await infisicalLoader();
    Object.assign(process.env, secrets);
  } catch (err) {
    console.warn('[Infisical] Skipping remote secrets, using local .env:', (err as Error).message);
  }

  const app = await NestFactory.create(AppModule);

  // 네이티브 앱은 Origin 을 보내지 않아 CORS 대상이 아니다. 브라우저 클라이언트만 명시한다.
  const corsOrigins = (process.env.CORS_ORIGINS ?? 'https://admin.hamddu.online')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: process.env.NODE_ENV === 'production' ? corsOrigins : true,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );

  // 운영에서는 API 명세를 공개하지 않는다 (스캐너에 엔드포인트 목록을 그대로 넘기게 됨)
  if (process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Hamddu API')
      .setDescription('함뜨 백엔드 API 명세')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
