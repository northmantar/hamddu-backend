# 1:1 채팅

## 실행

1. 서버의 `.env.prod`에 초기화용 `CHAT_MONGO_ROOT_PASSWORD`와 `CHAT_MONGO_PASSWORD`를 지정한다. 새 볼륨이면 각각 `openssl rand -hex 32`로 생성한다. 기존 볼륨이면 기존 값을 유지한다.
2. 백엔드가 사용하는 Infisical 프로젝트의 `INFISICAL_ENVIRONMENT` 환경(기본값 `production`)에 아래 시크릿을 등록한다. `<password>`에는 `.env.prod`의 `CHAT_MONGO_PASSWORD` 실제 값을 넣는다. 관리자 암호는 백엔드에 제공하지 않는다.

```dotenv
CHAT_ENABLED=false
CHAT_MONGODB_URI=mongodb://chat:<password>@chat-mongodb:27017/hamddu_chat?replicaSet=rs0
```

`CHAT_ENABLED`가 정확히 `true`일 때만 채팅을 활성화한다. 미설정, `false` 또는 다른 값이면 관리자 경로를 포함한 채팅 API는 404를 반환하고 소켓과 백엔드의 MongoDB 연결을 열지 않는다. 비활성화 중 워커가 처리하는 채팅 푸시는 발송 없이 완료되며 다시 켜도 재발송되지 않는다. MongoDB 컨테이너와 초기화 작업은 플래그와 독립적으로 실행된다.

백엔드는 시작할 때 Infisical에서 플래그와 URI를 읽는다. 최초 배포 이후 설정만 변경할 때는 `docker compose --env-file .env.prod restart app`으로 적용한다.

```sh
# MongoDB만 먼저 초기화한다. chat-init은 정상 완료 시 Exited (0)으로 표시된다.
docker compose --env-file .env.prod up -d chat-init
docker compose --env-file .env.prod ps -a chat-mongodb chat-init

# 채팅 API 배포 시 앱을 재빌드한다.
docker compose --env-file .env.prod up -d --build app
```

기본 Compose 파일은 호스트 포트를 열지 않고 단일 노드 rs0와 hamddu_chat DB 전용 계정을 초기화한다. 기존 chat_mongodb_data 볼륨은 그대로 사용하며 암호를 자동 변경하지 않는다. 이전에 초기화했다면 같은 프로젝트 이름과 기존 암호를 유지한다. 외부 MongoDB를 쓰는 경우 트랜잭션을 지원하는 복제 세트에 연결하고 DB 이름이 포함된 `CHAT_MONGODB_URI`를 API에 제공한다. 기능을 켰지만 URI가 없으면 채팅 REST는 503을 반환하고 소켓은 열리지 않는다.

- MongoDB 제한은 2 CPU와 메모리 2 GiB이며 WiredTiger 캐시는 0.75 GiB다. 단일 노드는 장애 시 자동 대체되지 않는다.
- 실시간 전송은 현재 PM2 단일 API 인스턴스를 전제로 한다. 프록시에서 아래 소켓 경로의 WebSocket 업그레이드를 허용한다.
- 메시지와 사진, 차단 및 신고는 MongoDB에 저장한다. 기존 PostgreSQL 백업에는 포함되지 않는다. 운영 전 별도 백업·복구와 보존 기간을 설정한다. 나가기와 거절은 기록을 숨기며 물리적으로 삭제하지 않는다.

## REST

기본 경로는 `/api/chats`이며 모든 요청에 `Authorization: Bearer <accessToken>`이 필요하다. ID는 UUID v4다.

1. `POST /direct`에 상대 userId, clientMessageId, content를 보낸다. 같은 두 회원은 한 방을 사용한다. 첫 요청에는 링크를 제한하고 텍스트 한 건만 허용한다.
2. `GET /rooms`에서 state가 pending이고 incoming이 true인 방을 찾아 수락하거나 거절한다. 거절 또는 대기 중 나가기는 양쪽 목록에서 요청을 숨기며 24시간 동안 재요청할 수 없다.
3. 수락 후 메시지를 보내고 화면에 표시한 마지막 seq로 읽음을 갱신한다. 재전송에는 같은 clientMessageId를 사용한다. 같은 방·발신자·키의 메시지는 한 번만 저장된다.

| 메서드 및 경로 | 입력과 동작 |
|---|---|
| POST /direct | userId, clientMessageId, content. 기존 활성 방이면 바로 전송 |
| GET /rooms?page=1 | 최근순 30개. roomId, peer, state, incoming, lastMessage, unread, readSeq, peerReadSeq, muted, blocked |
| GET /rooms/:id | 방 한 개의 요약. peer는 id, nickname, profileUrl 포함 |
| POST /rooms/:id/accept 또는 /reject | 요청을 받은 회원만 가능 |
| GET /rooms/:id/messages?before=31 | seq 내림차순 30건. before 미만, 생략하면 최신부터 |
| POST /rooms/:id/messages | clientMessageId, content. 공백만 있는 메시지는 거부하며 최대 2,000자 |
| POST /rooms/:id/images | multipart/form-data의 file 한 장과 clientMessageId. JPG, PNG, WebP 최대 10 MiB, 4천만 픽셀 |
| GET /messages/:id/image | 참여자만 WebP 조회 가능. 긴 변 최대 2048px |
| PATCH /rooms/:id/read | seq. 읽음 위치는 이전으로 돌아가지 않음 |
| GET /unread-count | 전체 미확인 메시지 수를 count로 반환 |
| PATCH /rooms/:id/mute | muted 불리언. 기본 푸시에는 본문과 닉네임이 포함되지 않음 |
| DELETE /rooms/:id | 활성 방에서는 본인만 나감. 이후 새 메시지를 받으면 그 시점부터 다시 표시 |
| POST 또는 DELETE /blocks/:id | 상대 회원 ID로 채팅 차단 또는 해제. 차단 중에는 양방향 전송 불가 |
| GET /blocks | 내가 차단한 회원 ID 배열 |
| POST /messages/:id/report | 상대 메시지 신고. reason은 spam, harassment, inappropriate, copyright, other 중 하나. description 선택 |
| GET /reports?page=1 | 관리자 전용. 신고된 메시지와 신고 사유, 상태를 30건씩 반환 |
| GET /reports/:id/image | 관리자 전용. 신고 ID로 해당 이미지 조회 |
| PATCH /reports/:id | 관리자 전용. status는 resolved 또는 rejected |

전송 응답 및 message:new 예시

```json
{
  "_id": "671ec45f-cb98-42d9-a043-640838c43d31",
  "roomId": "0c0e322c-f88e-4395-827d-5cdee58f018a",
  "senderId": "bee09310-2cc7-478a-86a5-78c677b56862",
  "clientMessageId": "b91069ab-4461-4bb1-b898-14a5d220e177",
  "type": "TEXT",
  "content": "어떤 실로 뜨셨나요?",
  "seq": 1,
  "createdAt": "2026-12-22T09:00:00.000Z"
}
```

IMAGE의 content는 빈 문자열이다. 이미지 조회에는 메시지의 _id를 사용한다.

## Socket.IO 4

```ts
const socket = io(apiOrigin, {
  path: "/api/chats/socket.io",
  transports: ["websocket"],
  auth: { token: accessToken },
});
socket.on("message:new", onMessage);
socket.on("message:read-updated", onRead);
socket.on("room:updated", refreshRooms);

const result = await socket.timeout(5000).emitWithAck("message:send", {
  roomId, clientMessageId, content,
});
await socket.timeout(5000).emitWithAck("message:read", { roomId, seq });
```

- 쓰기 이벤트에는 ACK 콜백이 필요하다. 성공하면 `{ status: 200, data }`, 실패하면 `{ status }`를 반환한다. 연결당 1분에 합계 60건까지 처리한다.
- message:new는 양쪽의 모든 연결로 전송한다. ACK와 중복될 수 있으므로 _id로 합치고 seq로 정렬한다. message:read-updated는 roomId, userId, seq를 전달한다. room:updated는 roomId를 전달한다.
- 토큰 만료 시 서버가 연결을 종료한다. 토큰을 갱신하고 새 auth로 연결한 뒤 방 목록과 최신 메시지를 다시 조회한다. 누락 구간은 before로 이전 페이지를 조회해 채운다.

## 통합 테스트

격리된 테스트용 복제 세트 URI를 CHAT_TEST_URI로 지정한다. 임의 이름의 chat_test_ DB를 생성하고 종료 시 해당 DB만 삭제한다. 미지정 시 이 테스트는 건너뛴다.

```sh
CHAT_TEST_URI='mongodb://127.0.0.1:27017/?directConnection=true' npm test -- --runInBand test/chats.spec.ts
```
