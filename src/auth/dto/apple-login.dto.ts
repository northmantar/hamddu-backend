import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class AppleLoginDto {
  @ApiProperty({
    description:
      '애플이 발급한 identity token(JWT). iOS 는 `ASAuthorizationAppleIDCredential.identityToken` 값을 그대로 보낸다.',
    example: 'eyJraWQiOiJXNldjT0tCIiwiYWxnIjoiUlMyNTYifQ...',
  })
  @IsString()
  identityToken: string;

  @ApiPropertyOptional({
    description:
      '앱이 인증 요청에 넣은 nonce 원문. 보내면 토큰의 nonce 클레임과 일치하는지 검증한다.',
  })
  @IsOptional()
  @IsString()
  nonce?: string;

  @ApiPropertyOptional({
    description:
      '애플이 최초 1회만 내려주는 이메일. identity token 에 이메일이 없을 때 대비용이며, ' +
      '토큰의 이메일이 있으면 그쪽이 우선한다. 없어도 가입·로그인은 정상 동작한다.',
    example: 'user@privaterelay.appleid.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;
}
