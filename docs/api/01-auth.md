# 1. SNS 로그인 인증 API

지원 플랫폼: 구글, 네이버(웹 OAuth 리다이렉트), 애플(앱이 토큰 전달).

## 1.1 `GET /auth/google`

구글 OAuth를 시작합니다. 유저의 브라우저를 구글 로그인 페이지로 리다이렉트합니다.

**Request**

- Headers: 없음
- Query Parameters: 없음
- Body: 없음

**Response (302)**

```
Location: https://accounts.google.com/o/oauth2/v2/auth?...
```

---

## 1.2 `GET /auth/google/callback`

구글 OAuth 콜백 (구글이 직접 호출, 프론트엔드에서 직접 호출하지 않음)

**Request**

- Headers: 없음
- Query Parameters


    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | code | string | Yes | 구글에서 발급한 인가 코드 |
    | state | string | No | CSRF 방지용 상태값 |
- Body: 없음

**Response (302)**

```
Location: {FRONTEND_URL}/auth/success?access_token=<jwt>&refresh_token=<token>&survey_required=<true|false>
Set-Cookie: refresh_token=<token>; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000
```

> 쿼리의 `refresh_token`은 쿠키를 쓸 수 없는 모바일 클라이언트용입니다. 웹은 쿠키를 쓰므로 무시하면 됩니다.

---

## 1.3 `GET /auth/naver`

네이버 OAuth를 시작합니다. 유저의 브라우저를 네이버 로그인 페이지로 리다이렉트합니다.

**Request**

- Headers: 없음
- Query Parameters: 없음
- Body: 없음

**Response (302)**

```
Location: https://nid.naver.com/oauth2.0/authorize?...
```

---

## 1.4 `GET /auth/naver/callback`

네이버 OAuth 콜백 (네이버가 직접 호출)

**Request**

- Headers: 없음
- Query Parameters:


    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | code | string | Yes | 네이버에서 발급한 인가 코드 |
    | state | string | Yes | CSRF 방지용 상태값 |
- Body: 없음

**Response (302)**

```
Location: {FRONTEND_URL}/auth/success?access_token=<jwt>&refresh_token=<token>&survey_required=<true|false>
Set-Cookie: refresh_token=<token>; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000
```

> 쿼리의 `refresh_token`은 쿠키를 쓸 수 없는 모바일 클라이언트용입니다. 웹은 쿠키를 쓰므로 무시하면 됩니다.

---

## 1.5 `POST /auth/apple`

애플 로그인. 앱이 애플에서 받은 identity token 을 서버로 보내면, 서버가 애플 공개키(JWKS)로 서명·`iss`·`aud`·만료를 검증하고 세션을 발급합니다.

> **다른 소셜 로그인과 다른 점**
> 구글/네이버는 인앱 브라우저로 OAuth를 처리하고 콜백 리다이렉트로 토큰을 넘기지만, 애플 로그인은 네이티브 다이얼로그라 브라우저를 거치지 않습니다. 그래서 쿠키를 쓸 수 없고 `refreshToken` 을 **응답 body 로 항상 내려줍니다.** 앱은 이 값을 저장해 두었다가 `POST /auth/refresh` 에 body 로 보냅니다.

**Request**

- Headers: 없음
- Query Parameters: 없음
- Body

    ```json
    {
      "identityToken": "eyJraWQiOiJXNldjT0tCIiwiYWxnIjoiUlMyNTYifQ...",
      "nonce": "raw-nonce-string",
      "email": "user@privaterelay.appleid.com"
    }
    ```

    | 필드 | 타입 | 필수 | 설명 |
    | --- | --- | --- | --- |
    | `identityToken` | string | Yes | `ASAuthorizationAppleIDCredential.identityToken` 값 (JWT) |
    | `nonce` | string | No | 인증 요청에 넣은 nonce 원문. 보내면 토큰의 `nonce` 클레임과 일치하는지 검증합니다. |
    | `email` | string | No | 애플이 최초 1회 credential 로만 내려준 이메일. identity token 에 이메일이 없을 때만 사용합니다. |

**Response (200)**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "a1b2c3...",
  "surveyRequired": true
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `accessToken` | string | 액세스 토큰 (30분) |
| `refreshToken` | string | 리프레시 토큰 (180일). 앱은 반드시 저장해야 합니다. |
| `surveyRequired` | boolean | 설문 미완료 여부. `true` 면 설문 화면으로 보냅니다. |

**이메일에 대해**

애플은 이메일을 **최초 인증 1회만** 주거나, 유저가 "이메일 가리기"를 선택하면 릴레이 주소(`@privaterelay.appleid.com`)를 주거나, 아예 주지 않습니다. 서버는 애플 유저 ID(`sub`)로 계정을 식별하므로 **이메일이 없어도 가입과 재로그인이 정상 동작합니다.** 이메일 없이 가입된 계정에 나중에 이메일이 들어오면 그때 채워 넣습니다.

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 401 | "유효하지 않은 애플 토큰입니다." |
| 401 | "애플 로그인 설정이 올바르지 않습니다." (서버에 `APPLE_CLIENT_ID` 미설정) |
| 409 | "이미 구글 계정으로 가입된 이메일입니다. 구글 로그인을 이용해주세요." |

409 응답 body 에는 클라이언트가 분기할 수 있도록 코드와 기존 가입 플랫폼이 함께 담깁니다. (`platform` 은 `google` \| `naver` \| `apple`, 판별 불가 시 `null`)

```json
{
  "code": "EMAIL_ALREADY_REGISTERED",
  "platform": "google",
  "message": "이미 구글 계정으로 가입된 이메일입니다. 구글 로그인을 이용해주세요."
}
```

> 이 409는 구글/네이버 로그인에서도 동일하게 발생합니다. 같은 이메일은 소셜 플랫폼을 통틀어 회원 계정 하나에만 붙습니다. (기존에는 이 경우 500이 났습니다.)

**서버 환경변수**

| 이름 | 설명 |
| --- | --- |
| `APPLE_CLIENT_ID` | 허용할 audience. 앱 번들 ID이며, 웹 서비스 ID도 함께 쓸 경우 콤마로 나열합니다. |

---

## 1.6 `POST /auth/refresh`

리프레시 토큰을 사용해 새 액세스 토큰을 발급받습니다.

> **웹 vs 모바일**
> 웹은 쿠키(`refresh_token`)만 쓰면 됩니다. 모바일은 인앱 브라우저(`ASWebAuthenticationSession`)로 OAuth를 처리해 쿠키 저장소가 앱과 분리되므로, 콜백 쿼리의 `refresh_token`을 저장해 두었다가 **body로** 보냅니다.

**Request**

- Headers: 없음
- Query Parameters: 없음
- Body: (쿠키가 없을 때만 필요)

    ```json
    {
      "refreshToken": "a1b2c3..."
    }
    ```

    | 필드 | 타입 | 필수 | 설명 |
    | --- | --- | --- | --- |
    | `refreshToken` | string | No | 쿠키가 없을 때 사용. 쿠키가 있으면 쿠키가 우선합니다. |
- Cookie: `refresh_token` (body를 안 보낼 경우 필수)

**Response (200)**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "d4e5f6..."
}
```

리프레시 토큰은 매 호출마다 회전됩니다. 쿠키로 요청하면 새 토큰이 `Set-Cookie`로만 내려가고 `refreshToken` 필드는 생략됩니다. **body로 요청한 경우에만** 회전된 토큰이 응답에 포함되며, 클라이언트는 이 값을 반드시 저장해야 합니다(이전 토큰은 즉시 무효).

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 401 | "유효하지 않은 리프레시 토큰입니다." |

---

## 1.7 `POST /auth/logout`

로그아웃 처리 (리프레시 토큰 무효화)

**Request**

- Headers: 없음
- Query Parameters: 없음
- Body: (쿠키가 없을 때만 필요)

    ```json
    {
      "refreshToken": "a1b2c3..."
    }
    ```
- Cookie: `refresh_token`

**Response (204)**

```
No Content
```
