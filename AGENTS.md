# AGENTS.md

이 파일은 에이전트가 Hamddu 백엔드 프로젝트에서 작업할 때 참고하는 지침서입니다.

---

## 프로젝트 개요

- **프레임워크**: NestJS + TypeORM
- **데이터베이스**: PostgreSQL (SnakeNamingStrategy 적용)
- **인증**: JWT (일반 유저 access_token 30분 / 어드민 access_token 3일, refresh_token 180일)
- **운영 환경**: Docker Compose (`app`, `app-postgres`, `app-redis`, `infisical`)
- **시크릿 관리**: Infisical (환경변수는 `.env.prod` 참조)

---

## 코드 구조

```
src/
├── entities/          # TypeORM 엔티티
├── enums/             # Enum 정의
├── {module}/          # 기능별 모듈
│   ├── dto/
│   ├── *.controller.ts
│   ├── *.service.ts
│   └── *.module.ts
└── migrations/        # DB 마이그레이션
```

---

## 자주 쓰는 명령어

### 빌드 / 테스트

```bash
npm run build       # TypeScript 컴파일
npm run test        # 전체 테스트
npm run test:cov    # 커버리지 측정
```

### Docker Compose

이 저장소에서 Docker Compose 명령을 실행하거나 안내할 때는 항상 `docker compose --env-file .env.prod <명령>` 형식을 사용한다. 빌드, 시작, 재생성, 재시작, 상태 확인, 로그 조회, 파일 복사, 컨테이너 내부 명령 실행에 모두 적용한다. `.env.prod`는 Infisical 인증 설정을 비롯한 운영 환경변수를 Compose에 전달한다.

### 마이그레이션 (Docker 환경)

```bash
# 마이그레이션 파일만 변경된 경우 (앱 재시작 불필요)
npm run build
docker compose --env-file .env.prod cp dist/migrations/. app:/app/dist/migrations/
docker compose --env-file .env.prod exec app npm run migration:run:prod

# 앱 코드도 변경된 경우 (전체 재빌드)
docker compose --env-file .env.prod build app && docker compose --env-file .env.prod up -d app
docker compose --env-file .env.prod exec app npm run migration:run:prod
```

### 컨테이너 운영

```bash
docker compose --env-file .env.prod up -d app          # 앱 시작
docker compose --env-file .env.prod restart app        # 앱 재시작
docker compose --env-file .env.prod logs -f app        # 로그 확인
docker compose --env-file .env.prod up -d --build app  # 프로덕션 재빌드
```

`app`을 재생성한 뒤에는 PM2에서 백엔드가 `online`인지 확인하고 API에 HTTP 요청을 보내 응답을 확인한다.

---

## API 개발 작업

API 추가·수정·버그 수정 등 백엔드 개발 작업 시 `/hamddu-api-dev` 스킬을 참고한다.
(코드 패턴, 테스트 작성, 문서 업데이트 가이드 포함)

## 커밋 메시지

커밋 제목은 `<prefix>: <한글 요약>` 형식으로 작성한다. 접두어는 변경 성격에 따라 영문 소문자 `feat`, `fix`, `docs`, `refactor`, `test`, `chore` 등을 사용한다. 제목의 요약과 본문(필요한 경우)은 한글로 작성한다.

```text
fix: 애플 로그인 토큰 오류 수정
docs: Docker Compose 운영 환경 파일 사용 지침 추가
```
